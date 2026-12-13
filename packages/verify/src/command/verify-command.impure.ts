import type { AbsolutePath, ExitCode, Io, Ports, SlotPool } from '@hancrafted/kernel';
import { readCheckoutFacts } from '../facts/checkout-facts.impure.ts';
import { readConfig } from '../facts/config.impure.ts';
import { gitCommonDir, readChanges } from '../facts/git-facts.impure.ts';
import { planFor, stepNames } from '../plan/plans.pure.ts';
import { findViolations, violationLines } from '../plan/preflight.pure.ts';
import { runPlan } from '../schedule/run-plan.impure.ts';
import { coveringStamp, readBasis, recordPass } from '../stamp/stamp.impure.ts';
import { pushedCommitsOf } from '../facts/git-facts.pure.ts';
import type { VerifyArgs } from './args.pure.ts';
import { describePlan } from './describe-plan.pure.ts';
import { verifyPushed } from '../push/verify-pushed.impure.ts';

export type PlanRequest = Extract<VerifyArgs, { kind: 'plan' }>;

export type VerifyPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };

export interface Session {
  readonly ports: VerifyPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

async function preflightPasses({ ports, cwd, io }: Session, requiredHooks: readonly string[]): Promise<boolean> {
  const violations = findViolations(await readCheckoutFacts(ports, cwd, requiredHooks));
  for (const line of violationLines(violations)) io.err(`${line}\n`);
  if (violations.length === 0) io.out('✔ preflight: node_modules, hooks and links are healthy\n');
  return violations.length === 0;
}

type Chosen = Awaited<ReturnType<typeof choose>>;

async function choose({ name, fromHook }: PlanRequest, { ports, cwd, io }: Session) {
  const config = await readConfig(ports, cwd);
  const pushStdin = fromHook ? await io.readStdin() : '';
  const changes = await readChanges(ports, { name, cwd, baseBranch: config.baseBranch, pushStdin });
  return { config, pushStdin, ...planFor(name, config, changes) };
}

function print(lines: readonly string[], io: Io): void {
  for (const line of lines) io.out(`${line}\n`);
}

async function passedBefore(chosen: Chosen, { ports, cwd, io }: Session): Promise<boolean> {
  const push = { commits: pushedCommitsOf(chosen.pushStdin), steps: stepNames(chosen.plan) };
  const stamp = await coveringStamp(ports, cwd, push);
  if (stamp === undefined) return false;
  io.out(`✔ verify:push: skipped, ${stamp.commit.slice(0, 12)} already passed with this config and lockfile\n`);
  return true;
}

async function runAndStamp(request: PlanRequest, chosen: Chosen, session: Session): Promise<boolean> {
  const { ports, cwd, io } = session;
  print(chosen.notes, io);
  const owner = { repo: (await gitCommonDir(ports, cwd)) ?? cwd, worktree: cwd };
  const { testBudgetMilliseconds } = chosen.config;
  const context = { pool: ports.slots, ports, root: cwd, owner, testBudgetMilliseconds };
  const basis = request.name === 'push' ? await readBasis(ports, cwd) : undefined;
  const passed = await runPlan(chosen.plan, context, io);
  if (passed && request.name === 'push')
    io.out(`${await recordPass(ports, cwd, { before: basis, steps: stepNames(chosen.plan) })}\n`);
  return passed;
}

async function runChosen(request: PlanRequest, chosen: Chosen, session: Session): Promise<ExitCode> {
  if (chosen.plan.preflight && !(await preflightPasses(session, chosen.config.hooks))) return 1;
  const inCheckout = () => runAndStamp(request, chosen, session);
  const passed = request.fromHook
    ? await verifyPushed(session, { stdin: chosen.pushStdin, inCheckout })
    : await inCheckout();
  return passed ? 0 : 1;
}

async function execute(request: PlanRequest, session: Session): Promise<ExitCode> {
  const chosen = await choose(request, session);
  if (request.dryRun) {
    print(describePlan(chosen.plan, chosen.notes), session.io);
    return 0;
  }
  if (request.fromHook && (await passedBefore(chosen, session))) return 0;
  return runChosen(request, chosen, session);
}

export async function runVerify(request: PlanRequest, session: Session): Promise<ExitCode> {
  try {
    return await execute(request, session);
  } catch (error) {
    session.io.err(`✖ verify ${request.name}: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
