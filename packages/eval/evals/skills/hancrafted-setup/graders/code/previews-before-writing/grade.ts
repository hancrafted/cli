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
} from '../../lib/commands.pure.ts';

const previewProblem = (calls: readonly HancraftedCall[], firstWrite: number): string | undefined => {
  const write = calls[firstWrite];
  const previewed = calls.slice(0, firstWrite).some((call) => isPreview(call) && call.subcommand === write?.subcommand);
  return previewed ? undefined : `the first write runs unpreviewed: ${write?.line ?? ''}`;
};

const grade: Grader = (_output, context) => {
  const text = commandsText(context.metadata?.files);
  const calls = hancraftedCalls(text ?? '');
  const firstWrite = calls.findIndex(isSetupWrite);
  const problem = firstProblem([
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (firstWrite === -1 ? 'the commands hold no init or update run that writes' : undefined),
    () => previewProblem(calls, firstWrite),
  ]);
  return verdict(problem === undefined, problem ?? 'a preview of the same command comes before the first write');
};

export default grade;
