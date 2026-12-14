import { parseExportArgs, type ExportArgs } from '../phoenix/export-args.pure.ts';
import { parseArgs, USAGE, type Args } from './cli-args.pure.ts';

export type Invocation =
  | { readonly kind: 'help' }
  | { readonly kind: 'provider' }
  | { readonly kind: 'judge' }
  | { readonly kind: 'export'; readonly args: ExportArgs }
  | { readonly kind: 'run'; readonly args: Args };

export const HELP = `${USAGE}
       hancrafted eval export <skill> [<run id or results folder>] [--repo <dir>]

<skill> is the folder name under evals/skills/ of the repo; the skill itself is installed from skills/<skill> at --ref.
--repo names the folder laid out like the skills repo (evals/skills, skills); it defaults to the current folder.
Every other argument goes to promptfoo eval.
`;

const isHelp = (word: string | undefined): boolean => word === undefined || word === '--help' || word === '-h';

export function parseInvocation(argv: readonly string[]): Invocation {
  const [first, ...rest] = argv;
  if (isHelp(first)) return { kind: 'help' };
  if (argv.length === 1 && (first === 'provider' || first === 'judge')) return { kind: first };
  if (first === 'export') return { kind: 'export', args: parseExportArgs(rest) };
  return { kind: 'run', args: parseArgs(argv) };
}
