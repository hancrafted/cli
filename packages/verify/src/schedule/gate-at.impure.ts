import type { AbsolutePath, Io } from '@hancrafted/kernel';

import { readCheckoutFacts } from '../facts/checkout-facts.impure.ts';
import { gitCommonDir } from '../facts/git-facts.impure.ts';
import type { Planned } from '../plan/plans.types.ts';
import { findViolations, violationLines } from '../plan/preflight.pure.ts';
import { runPlan } from './run-plan.impure.ts';
import type { Session } from './schedule.types.ts';

export function printLines(io: Io, lines: readonly string[]): void {
  for (const line of lines) io.out(`${line}\n`);
}

async function preflightPasses({ ports, cwd, io }: Session, root: AbsolutePath, hooks: readonly string[]) {
  const violations = findViolations(await readCheckoutFacts(ports, { root, checkout: cwd }, hooks));
  for (const line of violationLines(violations)) io.err(`${line}\n`);
  if (violations.length === 0) io.out('✔ preflight: node_modules, hooks and links are healthy\n');
  return violations.length === 0;
}

export async function gateAt(session: Session, root: AbsolutePath, { plan, notes, config }: Planned): Promise<boolean> {
  const { ports, cwd, io } = session;
  printLines(io, notes);
  if (plan.preflight && !(await preflightPasses(session, root, config.requiredHooks))) return false;
  const owner = { repo: (await gitCommonDir(ports, cwd)) ?? cwd, worktree: root };
  const { testBudgetMilliseconds } = config;
  const { stepSizes } = session;
  return runPlan(plan, { pool: ports.slots, ports, root, checkout: cwd, owner, testBudgetMilliseconds, stepSizes }, io);
}
