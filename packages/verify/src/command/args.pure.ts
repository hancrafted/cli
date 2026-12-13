import { PLAN_NAMES } from '../plan/plan-names.pure.ts';
import type { PlanName } from '../plan/plan.types.ts';

export type VerifyArgs =
  | { kind: 'plan'; name: PlanName; dryRun: boolean }
  | { kind: 'mutation'; gate: boolean }
  | { kind: 'status' }
  | { kind: 'usage' };

export const USAGE = `usage: hancrafted verify <${[...PLAN_NAMES, 'mutation'].join('|')}> [--gate] [--dry-run] | --status`;

export function parseArgs(argv: readonly string[]): VerifyArgs {
  const [first, ...rest] = argv;
  if (first === '--status') return rest.length === 0 ? { kind: 'status' } : { kind: 'usage' };
  if (first === 'mutation') {
    return rest.every((arg) => arg === '--gate') ? { kind: 'mutation', gate: rest.length > 0 } : { kind: 'usage' };
  }
  const name = PLAN_NAMES.find((candidate) => candidate === first);
  return name === undefined ? { kind: 'usage' } : { kind: 'plan', name, dryRun: rest.includes('--dry-run') };
}
