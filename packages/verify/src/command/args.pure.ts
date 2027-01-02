import { PLAN_NAMES } from '../plan/plan-names.pure.ts';
import type { GitHook, PlanName } from '../plan/plan.types.ts';
import type { VerifyArgs } from './args.types.ts';

const DEFAULT_PLAN: PlanName = 'all';

const HOOK_THAT_CALLS: Readonly<Partial<Record<PlanName, GitHook>>> = { commit: 'pre-commit', push: 'pre-push' };

export const USAGE = `usage: hancrafted verify [${[...PLAN_NAMES, 'mutation'].join('|')}] [--gate] [--dry-run] [--from-hook] | <plan> --skippable | --status (default plan: ${DEFAULT_PLAN})`;

const USAGE_ARGS: VerifyArgs = { kind: 'usage' };

const HELP_FLAGS: readonly string[] = ['--help', '-h'];

const onlyFlags = (flags: readonly string[], allowed: readonly string[]): boolean =>
  flags.every((flag) => allowed.includes(flag));

const planNamed = (positional: string | undefined): PlanName | undefined =>
  positional === undefined ? DEFAULT_PLAN : PLAN_NAMES.find((candidate) => candidate === positional);

export function parseArgs(argv: readonly string[]): VerifyArgs {
  if (argv.some((arg) => HELP_FLAGS.includes(arg))) return { kind: 'help' };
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

const QUESTIONS: readonly { flag: string; ask: (name: PlanName) => VerifyArgs }[] = [
  { flag: '--status', ask: () => ({ kind: 'status' }) },
  { flag: '--skippable', ask: (name) => ({ kind: 'skippable', name }) },
];

function planArgs(name: PlanName, flags: readonly string[]): VerifyArgs {
  const question = QUESTIONS.find(({ flag }) => flags.includes(flag));
  if (question !== undefined) return onlyFlags(flags, [question.flag]) ? question.ask(name) : USAGE_ARGS;
  const hook = HOOK_THAT_CALLS[name] ?? null;
  if (!onlyFlags(flags, hook === null ? ['--dry-run'] : ['--dry-run', '--from-hook'])) return USAGE_ARGS;
  return { kind: 'plan', name, dryRun: flags.includes('--dry-run'), hook: flags.includes('--from-hook') ? hook : null };
}
