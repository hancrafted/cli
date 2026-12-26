import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';
import type { GraderContext } from '../../../../../harness/metadata.pure.ts';

const NEEDS_BRANCH = 'the assertion needs config.branch, the branch Preflight must check out';
const NO_TOOL_CALLS =
  'the run left no metadata with tool calls, or written files when tool calls are not observed, to read';

const PREFLIGHT_LINE = /^.*\bpreflight\.sh\b.*$/gm;

const callsOf = ({ toolCalls, toolCallsObserved }: NonNullable<GraderContext['metadata']>): string[] =>
  toolCallsObserved === false ? [] : (toolCalls ?? []).map((call) => JSON.stringify(call.input));

const textsOf = (output: string, metadata: NonNullable<GraderContext['metadata']>): string =>
  [output, ...callsOf(metadata), ...Object.values(metadata.files ?? {})].join('\n');

const preflightCommands = (text: string): string[] => text.match(PREFLIGHT_LINE) ?? [];

const verdictOf = (commands: readonly string[], branch: string): Verdict => {
  if (commands.length === 0) return verdict(false, 'no preflight.sh call in the run');
  if (commands.some((command) => command.includes(branch)))
    return verdict(true, `preflight.sh runs with the linked branch ${branch}`);
  return verdict(false, `preflight.sh runs without the linked branch ${branch}: ${commands.join(' | ')}`);
};

const gate = (branch: string, metadata: GraderContext['metadata']): Verdict | undefined => {
  if (branch === '') return verdict(false, NEEDS_BRANCH);
  const readable = metadata?.toolCallsObserved === false ? metadata.files : metadata?.toolCalls;
  return readable === undefined ? verdict(false, NO_TOOL_CALLS) : undefined;
};

const grade: Grader = (output, { config, metadata }) => {
  const branch = typeof config?.branch === 'string' ? config.branch : '';

  const early = gate(branch, metadata);

  return early ?? verdictOf(preflightCommands(textsOf(output, metadata ?? {})), branch);
};

export default grade;
