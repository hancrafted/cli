import type { Io, Lease, SlotRequest } from '@hancrafted/kernel';

import { budgetReport, overBudget, scaledBudget } from '../budget/budget.pure.ts';
import { readCapabilities } from '../facts/capabilities.impure.ts';
import type { Capabilities } from '../facts/capabilities.types.ts';
import { errorText } from '../lib/error-text.pure.ts';
import type { Plan, Step, StepRun } from '../plan/plan.types.ts';
import { underBuildLock } from './build-lock.impure.ts';
import { outputSteps, writesOutputs } from './build-lock.pure.ts';
import { cpuRequestFor } from './cpu-request.pure.ts';
import { execStep, failedOnOutputs, outputProblems, rerunStep } from './exec-step.impure.ts';
import type { RunContext, StepResult } from './schedule.types.ts';
import { describeRequirement, loweredMinimumNote, stepReport } from './step-report.pure.ts';

type Outcome = StepResult;

function failureRun(error: unknown): StepRun {
  return {
    code: 1,
    output: `${errorText(error)}\n`,
    milliseconds: 0,
    timeoutScale: 1,
  };
}

interface Scope {
  plan: Plan;
  context: RunContext;
  io: Io;
}

type Exec = (lease: Lease) => Promise<StepRun>;

async function underLease(step: Step, { plan, context, io }: Scope, exec: Exec): Promise<StepRun> {
  const { ports, stepSizes } = context;
  const basis = { cores: ports.machine.cores, stepSizes: stepSizes?.() };
  const request: SlotRequest = cpuRequestFor(step, plan.priority, basis);
  const owner = { ...context.owner, label: `${plan.label}:${step.name}` };
  const lease: Lease = await context.pool.acquire(request, owner);
  const note = loweredMinimumNote(step.name, lease);
  const pinned = plan.audience === 'ci' && ports.machine.continuousIntegration;
  try {
    if (note !== undefined) io.out(note);
    return await exec(pinned ? { ...lease, timeoutScale: 1 } : lease);
  } finally {
    lease.release();
  }
}

function annotationText(warning: string): string {
  return warning.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function printStep(outcome: Outcome, { context, io }: Scope): Outcome {
  const { step, run } = outcome;
  io.out(`${stepReport(step, run)}\n`);
  if (run.warning !== undefined && context.ports.machine.variables.GITHUB_ACTIONS === 'true')
    io.out(`::warning::${annotationText(run.warning)}\n`);
  return outcome;
}

async function runStep(step: Step, scope: Scope, exec: Exec): Promise<Outcome> {
  const run = await underLease(step, scope, exec).catch(failureRun);
  return printStep({ step, run }, scope);
}

async function rerunLost(outcome: Outcome, since: number, scope: Scope): Promise<Outcome> {
  const { step, run } = outcome;
  const problems = outputProblems(outcome, since, scope.context);
  if (problems.length === 0 || run.warning !== undefined) return outcome;
  return runStep(step, scope, (lease) => rerunStep({ step, problems }, lease, scope.context));
}

function failLost(outcome: Outcome, since: number, scope: Scope): Outcome {
  const { step, run } = outcome;
  const problems = outputProblems(outcome, since, scope.context);
  if (problems.length === 0) return outcome;
  const failed = failedOnOutputs(step, run, problems);
  const { code, output, milliseconds, timeoutScale } = failed;
  printStep({ step, run: { code, output, milliseconds, timeoutScale } }, scope);
  return { step, run: failed };
}

async function runTestStepsFirst(phase: readonly Step[], scope: Scope): Promise<Outcome[]> {
  const asking = [...phase].sort((a, b) => Number(a.test === undefined) - Number(b.test === undefined));
  const ran = await Promise.all(
    asking.map((step) => runStep(step, scope, (lease) => execStep(step, lease, scope.context))),
  );
  return ran.sort((a, b) => phase.indexOf(a.step) - phase.indexOf(b.step));
}

async function runPhase(phase: readonly Step[], scope: Scope): Promise<Outcome[]> {
  const since = scope.context.ports.clock.now();
  const ran = await runTestStepsFirst(phase, scope);
  const rerun = await Promise.all(ran.map((outcome) => rerunLost(outcome, since, scope)));
  return rerun.map((outcome) => failLost(outcome, since, scope));
}

function runPhaseHoldingOutputs(phase: readonly Step[], scope: Scope): Promise<Outcome[]> {
  if (!writesOutputs(phase)) return runPhase(phase, scope);
  const { ports, root } = scope.context;
  const request = { ports, root, io: scope.io, label: scope.plan.label, steps: outputSteps(phase) };
  return underBuildLock(request, () => runPhase(phase, scope));
}

function passLine(label: string, notes: readonly string[]): string {
  return notes.length === 0 ? `✔ ${label}: PASS\n` : `✔ ${label}: PASS (${notes.join('; ')})\n`;
}

function warningNote(outcomes: readonly Outcome[]): string[] {
  const count = outcomes.filter(({ run }) => run.warning !== undefined).length;
  if (count === 0) return [];
  return [`${count} ${count === 1 ? 'warning' : 'warnings'}`];
}

function printBudget(outcomes: readonly Outcome[], context: RunContext, io: Io): boolean {
  let exceeded = false;
  for (const { step, run } of outcomes) {
    if (step.test?.suite !== 'fast' || run.report === undefined) continue;
    const budget = scaledBudget(context.testBudgetMilliseconds, run.timeoutScale);
    const over = overBudget(run.report, budget, context.root);
    for (const line of budgetReport(over, budget, run.timeoutScale)) io.out(`${line}\n`);
    exceeded ||= over.length > 0;
  }
  return exceeded;
}

async function runnable(plan: Plan, capabilities: Capabilities, io: Io): Promise<Plan> {
  const phases: Step[][] = [];
  for (const phase of plan.phases) {
    const kept: Step[] = [];
    for (const step of phase) {
      if (step.requires === undefined || (await capabilities.has(step.requires))) kept.push(step);
      else io.out(`○ ${step.name} skipped (${describeRequirement(step.requires)})\n`);
    }
    phases.push(kept);
  }
  return { ...plan, phases };
}

interface LostBin {
  step: string;
  line: string;
}

async function lostBins(plan: Plan, { ports, root, checkout }: RunContext): Promise<LostBin[]> {
  const here = readCapabilities(ports, root);
  const there = readCapabilities(ports, checkout);
  const lost: LostBin[] = [];
  for (const { name, requires } of plan.phases.flat()) {
    if (requires === undefined || !('bin' in requires)) continue;
    const bin = { bin: requires.bin };
    if (!(await here.has(bin)) && (await there.has(bin))) {
      lost.push({
        step: name,
        line: `✖ ${name}: ${requires.bin} is installed in ${checkout} but not found in ${root}`,
      });
    }
  }
  return lost;
}

function printLost(lost: readonly LostBin[], plan: Plan, io: Io): void {
  for (const { line } of lost) io.out(`${line}\n`);
  io.out(`✖ ${plan.label}: FAIL in ${lost.map(({ step }) => step).join(', ')}\n`);
}

export async function runPlan(plan: Plan, context: RunContext, io: Io): Promise<boolean> {
  const lost = await lostBins(plan, context);
  if (lost.length > 0) {
    printLost(lost, plan, io);
    return false;
  }
  const { phases } = await runnable(plan, readCapabilities(context.ports, context.root), io);
  const all: Outcome[] = [];
  for (const phase of phases) {
    const outcomes = await runPhaseHoldingOutputs(phase, { plan, context, io });
    all.push(...outcomes);
    const failed = outcomes.filter(({ run }) => run.code !== 0).map(({ step }) => step.name);
    if (failed.length > 0) {
      printBudget(all, context, io);
      io.out(`✖ ${plan.label}: FAIL in ${failed.join(', ')}\n`);
      return false;
    }
  }
  if (printBudget(all, context, io)) {
    if (plan.audience === 'ci') {
      io.out(`✖ ${plan.label}: FAIL in the test budget\n`);
      return false;
    }
    io.out(passLine(plan.label, [...warningNote(all), 'test budget exceeded: a warning in this plan']));
    return true;
  }
  io.out(passLine(plan.label, warningNote(all)));
  return true;
}
