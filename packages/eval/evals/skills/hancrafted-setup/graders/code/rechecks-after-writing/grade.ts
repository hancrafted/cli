import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import {
  COMMANDS_FILE,
  commandsText,
  firstProblem,
  type HancraftedCall,
  hancraftedCalls,
  isSetupWrite,
} from '../../lib/commands.pure.ts';

const isUpdateCheck = (call: HancraftedCall): boolean => call.subcommand === 'update' && call.bare.has('check');

const recheckProblem = (calls: readonly HancraftedCall[], lastWrite: number): string | undefined =>
  calls.slice(lastWrite + 1).some(isUpdateCheck)
    ? undefined
    : `no update --check after ${calls[lastWrite]?.line ?? 'the last write'}`;

const grade: Grader = (_output, context) => {
  const text = commandsText(context.metadata?.files);
  const calls = hancraftedCalls(text ?? '');
  const lastWrite = calls.findLastIndex(isSetupWrite);
  const problem = firstProblem([
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (lastWrite === -1 ? 'the commands hold no init or update run that writes' : undefined),
    () => recheckProblem(calls, lastWrite),
  ]);
  return verdict(problem === undefined, problem ?? 'update --check follows the last write');
};

export default grade;
