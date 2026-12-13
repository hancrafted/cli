import type { Io, Lease, SlotRequest } from '@hancrafted/kernel';
import { budgetReport, overBudget, scaledBudget } from '../budget/budget.pure.ts';
import { readCapabilities } from '../facts/capabilities.impure.ts';
import type { Capabilities } from '../facts/capabilities.types.ts';
import { errorText } from '../lib/error-text.pure.ts';
import type { Plan, Step, StepRun } from '../plan/plan.types.ts';
import { cpuRequestFor } from './cpu-request.pure.ts';
import { execStep } from './exec-step.impure.ts';
import type { RunContext } from './schedule.types.ts';
import { describeRequirement, stepReport } from './step-report.pure.ts';

interface Outcome {
  step: Step;
  run: StepRun;
}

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

async function underLease(step: Step, { plan, context }: Scope): Promise<StepRun> {
  const request: SlotRequest = cpuRequestFor(step, context.ports.machine.cores, plan.name);
  const owner = { ...context.owner, label: `${plan.label}:${step.name}` };
  const lease: Lease = await context.pool.acquire(request, owner);
  const pinned = plan.audience === 'ci' && context.ports.machine.continuousIntegration;
  try {
    return await execStep(step, pinned ? { ...lease, timeoutScale: 1 } : lease, context);
  } finally {
    lease.release();
  }
}

async function runStep(step: Step, scope: Scope): Promise<Outcome> {
  const run = await underLease(step, scope).catch(failureRun);
  scope.io.out(`${stepReport(step, run)}\n`);
  return { step, run };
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

function runnable(plan: Plan, capabilities: Capabilities, io: Io): Plan {
  const phases = plan.phases.map((phase) =>
    phase.filter((step) => {
      if (step.requires === undefined || capabilities.has(step.requires)) return true;
      io.out(`○ ${step.name} skipped (${describeRequirement(step.requires)})\n`);
      return false;
    }),
  );
  return { ...plan, phases };
}

interface LostBin {
  step: string;
  line: string;
}

function lostBins(plan: Plan, { ports, root, checkout }: RunContext): LostBin[] {
  const here = readCapabilities(ports, root);
  const there = readCapabilities(ports, checkout);
  return plan.phases.flat().flatMap(({ name, requires }) => {
    const lost = requires !== undefined && 'bin' in requires && !here.has(requires) && there.has(requires);
    return lost
      ? [{ step: name, line: `✖ ${name}: ${requires.bin} is installed in ${checkout} but not found in ${root}` }]
      : [];
  });
}

function printLost(lost: readonly LostBin[], plan: Plan, io: Io): void {
  for (const { line } of lost) io.out(`${line}\n`);
  io.out(`✖ ${plan.label}: FAIL in ${lost.map(({ step }) => step).join(', ')}\n`);
}

export async function runPlan(plan: Plan, context: RunContext, io: Io): Promise<boolean> {
  const lost = lostBins(plan, context);
  if (lost.length > 0) {
    printLost(lost, plan, io);
    return false;
  }
  const { phases } = runnable(plan, readCapabilities(context.ports, context.root), io);
  const all: Outcome[] = [];
  for (const phase of phases) {
    const outcomes = await Promise.all(phase.map((step) => runStep(step, { plan, context, io })));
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
    io.out(`✔ ${plan.label}: PASS (test budget exceeded: a warning in this plan)\n`);
    return true;
  }
  io.out(`✔ ${plan.label}: PASS\n`);
  return true;
}
