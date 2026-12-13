import type { InitArgs } from './args.types.ts';

export const USAGE = 'usage: hancrafted init [--yes] [--dry-run] | init render <out-dir> [--packs <pack>[,<pack>...]]';

const USAGE_ARGS: InitArgs = { kind: 'usage' };

const FLAGS = ['--yes', '--dry-run'];

const HELP = ['--help', '-h'];

export function parseArgs(argv: readonly string[]): InitArgs {
  const [first, ...rest] = argv;
  if (argv.some((arg) => HELP.includes(arg))) return { kind: 'help' };
  if (first === 'render') return { kind: 'render', rest };
  if (!argv.every((arg) => FLAGS.includes(arg))) return USAGE_ARGS;
  return { kind: 'init', yes: argv.includes('--yes'), dryRun: argv.includes('--dry-run') };
}
