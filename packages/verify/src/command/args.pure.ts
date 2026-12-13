import { PLAN_NAMES } from '../plan/plan-names.pure.ts';
import type { PlanName } from '../plan/plan.types.ts';

export type VerifyArgs =
  | { kind: 'plan'; name: PlanName; dryRun: boolean; fromHook: boolean }
  | { kind: 'mutation'; gate: boolean }
  | { kind: 'status' }
  | { kind: 'usage' };

const DEFAULT_PLAN: PlanName = 'all';

export const USAGE = `usage: hancrafted verify [${[...PLAN_NAMES, 'mutation'].join('|')}] [--gate] [--dry-run] [--from-hook] | --status (default plan: ${DEFAULT_PLAN})`;

const USAGE_ARGS: VerifyArgs = { kind: 'usage' };

const onlyFlags = (flags: readonly string[], allowed: readonly string[]): boolean =>
  flags.every((flag) => allowed.includes(flag));

const planNamed = (positional: string | undefined): PlanName | undefined =>
  positional === undefined ? DEFAULT_PLAN : PLAN_NAMES.find((candidate) => candidate === positional);

export function parseArgs(argv: readonly string[]): VerifyArgs {
  const flags = argv.filter((arg) => arg.startsWith('--'));
  const positionals = argv.filter((arg) => !arg.startsWith('--'));
  const [positional] = positionals;
  if (positionals.length > 1) return USAGE_ARGS;
  if (positional === 'mutation') {
    return onlyFlags(flags, ['--gate']) ? { kind: 'mutation', gate: flags.length > 0 } : USAGE_ARGS;
  }
  const name = planNamed(positional);
  return name === undefined ? USAGE_ARGS : planArgs(name, flags);
}

function planArgs(name: PlanName, flags: readonly string[]): VerifyArgs {
  if (flags.includes('--status')) return onlyFlags(flags, ['--status']) ? { kind: 'status' } : USAGE_ARGS;
  const allowed = name === 'push' || name === 'commit' ? ['--dry-run', '--from-hook'] : ['--dry-run'];
  if (!onlyFlags(flags, allowed)) return USAGE_ARGS;
  return { kind: 'plan', name, dryRun: flags.includes('--dry-run'), fromHook: flags.includes('--from-hook') };
}
