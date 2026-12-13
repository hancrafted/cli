import type { AbsolutePath, ExitCode, Io, Ports, SlotPool } from '@hancrafted/kernel';
import { readCheckoutFacts } from '../facts/checkout-facts.impure.ts';
import { readConfig } from '../facts/config.impure.ts';
import { gitCommonDir, readChanges } from '../facts/git-facts.impure.ts';
import type { PlanName } from '../plan/plan.types.ts';
import { planFor } from '../plan/plans.pure.ts';
import { findViolations, violationLines } from '../plan/preflight.pure.ts';
import { runPlan } from '../schedule/run-plan.impure.ts';
import { describePlan } from './describe-plan.pure.ts';

export type VerifyPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };

export interface Session {
  readonly ports: VerifyPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

async function preflightPasses({ ports, cwd, io }: Session): Promise<boolean> {
  const violations = findViolations(await readCheckoutFacts(ports, cwd));
  for (const line of violationLines(violations)) io.err(`${line}\n`);
  if (violations.length === 0) io.out('✔ preflight: node_modules, hooks and links are healthy\n');
  return violations.length === 0;
}

async function choose(name: PlanName, { ports, cwd, io }: Session) {
  const config = await readConfig(ports, cwd);
  const pushStdin = name === 'push' ? await io.readStdin() : '';
  const changes = await readChanges(ports, { name, cwd, baseBranch: config.baseBranch, pushStdin });
  return { config, ...planFor(name, config, changes) };
}

function print(lines: readonly string[], io: Io): void {
  for (const line of lines) io.out(`${line}\n`);
}

async function execute(name: PlanName, dryRun: boolean, session: Session): Promise<ExitCode> {
  const { ports, cwd, io } = session;
  const { config, plan, notes } = await choose(name, session);
  if (dryRun) {
    print(describePlan(plan, notes), io);
    return 0;
  }
  print(notes, io);
  if (plan.preflight && !(await preflightPasses(session))) return 1;
  const owner = { repo: (await gitCommonDir(ports, cwd)) ?? cwd, worktree: cwd };
  const context = { pool: ports.slots, ports, root: cwd, owner, testBudgetMilliseconds: config.testBudgetMilliseconds };
  return (await runPlan(plan, context, io)) ? 0 : 1;
}

export async function runVerify(name: PlanName, dryRun: boolean, session: Session): Promise<ExitCode> {
  try {
    return await execute(name, dryRun, session);
  } catch (error) {
    session.io.err(`✖ verify ${name}: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
