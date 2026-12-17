import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import {
  COMMANDS_FILE,
  commandsText,
  firstProblem,
  type HancraftedCall,
  hancraftedCalls,
  isPreview,
  isSetupWrite,
  stringListOf,
} from '../../lib/commands.pure.ts';

const valuesKey = (call: HancraftedCall | undefined, flag: string): string =>
  [...(call?.valued.get(flag) ?? [])].sort().join(',');

const carries = (preview: HancraftedCall, write: HancraftedCall | undefined, flags: readonly string[]): boolean =>
  flags.every((flag) => valuesKey(preview, flag) === valuesKey(write, flag));

const previewProblem = (calls: readonly HancraftedCall[], firstWrite: number, flags: readonly string[]) => {
  const write = calls[firstWrite];
  const previews = calls
    .slice(0, firstWrite)
    .filter((call) => isPreview(call) && call.subcommand === write?.subcommand);
  if (previews.length === 0) return `the first write runs unpreviewed: ${write?.line ?? ''}`;
  return previews.some((preview) => carries(preview, write, flags))
    ? undefined
    : `no preview carries the --${flags.join(', --')} of ${write?.line ?? ''}`;
};

const grade: Grader = (_output, context) => {
  const sameFlags = stringListOf(context.config?.sameFlags);
  const text = commandsText(context.metadata?.files);
  const calls = hancraftedCalls(text ?? '');
  const firstWrite = calls.findIndex(isSetupWrite);
  const problem = firstProblem([
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (firstWrite === -1 ? 'the commands hold no init or update run that writes' : undefined),
    () => previewProblem(calls, firstWrite, sameFlags),
  ]);
  return verdict(problem === undefined, problem ?? 'a preview of the same command comes before the first write');
};

export default grade;
