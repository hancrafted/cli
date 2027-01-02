import { parseExportArgs, type ExportArgs } from '../phoenix/export-args.pure.ts';
import { parseArgs, PROMPTFOO_OPTIONS_TEXT, REPEATABLE_OPTION, USAGE, type Args } from './cli-args.pure.ts';

export type Invocation =
  | { readonly kind: 'help' }
  | { readonly kind: 'provider' }
  | { readonly kind: 'judge' }
  | { readonly kind: 'export'; readonly args: ExportArgs }
  | { readonly kind: 'run'; readonly args: Args };

export const HELP = `${USAGE}
       hancrafted evals export <skill> [<run id or results folder>] [--repo <dir>]

<skill> is the folder name under evals/skills/, or under a folder that evals.suiteFolders names; the skill itself is installed from skills/<skill> at --ref.
For fake-cli, a private suite takes precedence over evals/harness/smoke/.
--repo names the folder laid out like the skills repo (evals/skills, skills); it defaults to the current folder.
--trace-content puts prompt, response and tool content in that run's traces, which stay out by default. It applies to that run only; the run prints a notice and its report says so. It cannot combine with --regrade.
promptfoo gets only ${PROMPTFOO_OPTIONS_TEXT}, each with one value; only ${REPEATABLE_OPTION} may be repeated. Every other option is refused.
`;

const isHelp = (word: string | undefined): boolean => word === undefined || word === '--help' || word === '-h';

export function parseInvocation(argv: readonly string[]): Invocation {
  const [first, ...rest] = argv;
  if (isHelp(first)) return { kind: 'help' };
  if (argv.length === 1 && (first === 'provider' || first === 'judge')) return { kind: first };
  if (first === 'export') return { kind: 'export', args: parseExportArgs(rest) };
  return { kind: 'run', args: parseArgs(argv) };
}
