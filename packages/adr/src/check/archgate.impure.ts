import { posix } from 'node:path';
import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';
import type { AdrArgs } from '../command/args.types.ts';
import type { Session } from '../command/session.types.ts';

const ARCHGATE = 'archgate';
const BASE_THAT_NEVER_RESOLVES = 'refs/hancrafted/no-base';

const ARCHGATE_VIOLATIONS = 1;
const ARCHGATE_RULE_ERROR = 2;

const OUTPUT_FLAG_ADDED_IN = '0.52.0';
const OUTPUT_FLAG_UNKNOWN = /unknown option '--output'/;

const outputFlagUnsupported = (code: number | null, stderr: string): boolean =>
  code === ARCHGATE_VIOLATIONS && OUTPUT_FLAG_UNKNOWN.test(stderr);

const REFUSED_HINT =
  "adr check: the rules above name their ADR; read it in .archgate/adrs/ for why and how to fix. '--output json' prints the machine format.\n";

const unsupportedOutputNote = (tool: string): string =>
  `adr: ${tool} does not know --output, which archgate added in ${OUTPUT_FLAG_ADDED_IN}; install archgate ${OUTPUT_FLAG_ADDED_IN} or newer (the npm package runs the binary cached in ~/.archgate/bin, whatever version the project pins)\n`;

const CRASHED_NOTE =
  "adr check: a rule crashed, so the ADRs are not fully checked; archgate marks the rule with 'Rule error', repair it in .archgate/adrs/ and run adr check again\n";

const noAnswerNote = (code: number | null): string =>
  code === null
    ? 'adr: archgate was killed, so the ADRs are not fully checked; run adr check again\n'
    : `adr: archgate ended with the exit code ${code}, which it does not document, so the ADRs are not fully checked; run 'archgate check' to see why\n`;

type CheckArgs = Extract<AdrArgs, { kind: 'check' }>;

const closingOf = (
  tool: string,
  { code, stderr }: { code: number | null; stderr: string },
  output: CheckArgs['output'],
): { note: string; exit: ExitCode } => {
  if (code === 0) return { note: '', exit: 0 };
  if (outputFlagUnsupported(code, stderr)) return { note: unsupportedOutputNote(tool), exit: 3 };
  if (code === ARCHGATE_VIOLATIONS) return { note: output === 'console' ? REFUSED_HINT : '', exit: 1 };
  if (code === ARCHGATE_RULE_ERROR) return { note: output === 'console' ? CRASHED_NOTE : '', exit: 3 };
  return { note: noAnswerNote(code), exit: 3 };
};

export async function runArchgate({ base, output }: CheckArgs, { ports, cwd, io }: Session): Promise<ExitCode> {
  const tool = ports.proc.which(ARCHGATE, cwd);
  if (tool === undefined) {
    io.err(`adr: ${ARCHGATE} is not installed (looked in node_modules/.bin and on PATH)\n`);
    return 3;
  }
  if (ports.fs.kindOf(posix.join(cwd, '.archgate') as AbsolutePath, false) === undefined) {
    io.err(
      `adr: no .archgate folder in ${cwd}; run 'hancrafted init' to set up a project, or 'hancrafted adr sync' to add the shipped ADRs to this one\n`,
    );
    return 3;
  }
  const args = ['check', '--base', base ?? BASE_THAT_NEVER_RESOLVES, '--output', output];
  const result = await ports.proc.run({
    command: tool,
    args,
    cwd,
    environment: ports.machine.baseEnvironment(),
    output: 'capture',
  });
  io.out(result.stdout);
  io.err(result.stderr);
  const closing = closingOf(tool, result, output);
  if (closing.note !== '') io.err(closing.note);
  return closing.exit;
}
