export type InitArgs =
  | { kind: 'init'; yes: boolean; dryRun: boolean }
  | { kind: 'render'; rest: readonly string[] }
  | { kind: 'usage' };

export const USAGE = 'usage: hancrafted init [--yes] [--dry-run] | init render <out-dir> [--packs <pack>[,<pack>...]]';

const USAGE_ARGS: InitArgs = { kind: 'usage' };

const FLAGS = ['--yes', '--dry-run'];

export function parseArgs(argv: readonly string[]): InitArgs {
  const [first, ...rest] = argv;
  if (first === 'render') return { kind: 'render', rest };
  if (!argv.every((arg) => FLAGS.includes(arg))) return USAGE_ARGS;
  return { kind: 'init', yes: argv.includes('--yes'), dryRun: argv.includes('--dry-run') };
}
