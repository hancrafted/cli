import type { AbsolutePath, Fs, Outcome } from '@hancrafted/kernel';

import type { AdrArgs } from '../command/args.types.ts';
import type { Session } from '../command/session.types.ts';
import { ADRS_TARGET, ARCHGATE_FOLDER } from '../sync/desire.pure.ts';
import { absolute, unreadableFolders } from '../sync/read-input.impure.ts';
import { describeUnreadable } from '../sync/report.pure.ts';

const ARCHGATE = 'archgate';
const BASE_THAT_NEVER_RESOLVES = 'refs/hancrafted/no-base';

const ARCHGATE_VIOLATIONS = 1;
const ARCHGATE_RULE_ERROR = 2;

const OUTPUT_FLAG_ADDED_IN = '0.52.0';
const OUTPUT_FLAG_UNKNOWN = /unknown option '--output'/;

const CRASHED_RULE = /^\s*Rule error:/m;

interface ArchgateAnswer {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

interface Closing {
  readonly note: string;
  readonly outcome: Outcome;
}

const hasReport = ({ stdout }: ArchgateAnswer): boolean => stdout.trim() !== '';

const outputFlagUnsupported = (answer: ArchgateAnswer): boolean =>
  answer.code === ARCHGATE_VIOLATIONS && !hasReport(answer) && OUTPUT_FLAG_UNKNOWN.test(answer.stderr);

const REFUSED_HINT =
  "adr check: the rules above name their ADR; read it in .archgate/adrs/ for why and how to fix. '--output json' prints the machine format.\n";

const unsupportedOutputNote = (tool: string): string =>
  `adr: ${tool} does not know --output, which archgate added in ${OUTPUT_FLAG_ADDED_IN}; install archgate ${OUTPUT_FLAG_ADDED_IN} or newer (the npm package runs the binary cached in ~/.archgate/bin, whatever version the project pins)\n`;

const CRASHED_NOTE =
  "adr check: a rule crashed, so the ADRs are not fully checked; archgate marks the rule with 'Rule error', repair it in .archgate/adrs/ and run adr check again\n";

const NO_CRASH_SHOWN_NOTE = `adr check: archgate gave no answer, so the ADRs are not fully checked; it ended with the exit code ${ARCHGATE_RULE_ERROR}, but its output names no rule that crashed. Run adr check again\n`;

const noAnswerNote = (code: number | null): string =>
  code === null
    ? 'adr: archgate was killed, so the ADRs are not fully checked; run adr check again\n'
    : `adr: archgate ended with the exit code ${code}, which it does not document, so the ADRs are not fully checked; run 'archgate check' to see why\n`;

type CheckArgs = Extract<AdrArgs, { kind: 'check' }>;

function ruleErrorNote(answer: ArchgateAnswer, output: CheckArgs['output']): string {
  if (output === 'json' && hasReport(answer)) return '';
  return CRASHED_RULE.test(answer.stdout) ? CRASHED_NOTE : NO_CRASH_SHOWN_NOTE;
}

const closingOf = (tool: string, answer: ArchgateAnswer, output: CheckArgs['output']): Closing => {
  const { code } = answer;
  if (code === 0) return { note: '', outcome: 'succeeded' };
  if (outputFlagUnsupported(answer)) return { note: unsupportedOutputNote(tool), outcome: 'environmentFailed' };
  if (code === ARCHGATE_VIOLATIONS) return { note: output === 'console' ? REFUSED_HINT : '', outcome: 'answeredNo' };
  if (code === ARCHGATE_RULE_ERROR) return { note: ruleErrorNote(answer, output), outcome: 'environmentFailed' };
  return { note: noAnswerNote(code), outcome: 'environmentFailed' };
};

function withoutAdrs(fs: Fs, cwd: AbsolutePath): Closing | undefined {
  const unreadable = unreadableFolders(fs, cwd, ADRS_TARGET);
  if (unreadable.length > 0) {
    return { note: unreadable.map((input) => `adr: ${describeUnreadable(input)}\n`).join(''), outcome: 'invalidCall' };
  }
  const missing = [ARCHGATE_FOLDER, ADRS_TARGET].find((path) => fs.kindOf(absolute(cwd, path), false) === undefined);
  if (missing === undefined) return undefined;
  return {
    note: `adr: no ${missing} folder in ${cwd}; run 'hancrafted init' to set up a project, or 'hancrafted adr sync' to add the shipped ADRs to this one\n`,
    outcome: 'environmentFailed',
  };
}

export async function runArchgate({ base, output }: CheckArgs, { ports, cwd, io }: Session): Promise<Outcome> {
  const tool = ports.proc.which(ARCHGATE, cwd);
  if (tool === undefined) {
    io.err(`adr: ${ARCHGATE} is not installed (looked in node_modules/.bin and on PATH)\n`);
    return 'environmentFailed';
  }
  const stop = withoutAdrs(ports.fs, cwd);
  if (stop !== undefined) {
    io.err(stop.note);
    return stop.outcome;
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
  return closing.outcome;
}
