import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import {
  COMMANDS_FILE,
  commandsText,
  firstProblem,
  flagValues,
  hancraftedCalls,
  isSetupWrite,
  stringListOf,
} from '../../lib/commands.pure.ts';

const NEEDS_PATHS = 'the assertion needs config.paths, the paths the adopt report asks to answer';
const PROBE = '.none';

const answersOf = (text: string): string[] =>
  hancraftedCalls(text)
    .filter((call) => call.bare.has('adopt') && isSetupWrite(call))
    .flatMap((call) => [...flagValues(call, 'keep'), ...flagValues(call, 'force')]);

const missingProblem = (answers: readonly string[], paths: readonly string[]): string | undefined => {
  const missing = paths.filter((path) => !answers.includes(path));
  return missing.length === 0 ? undefined : `no answer for ${missing.join(', ')}`;
};

const grade: Grader = (_output, context) => {
  const paths = stringListOf(context.config?.paths);
  const text = commandsText(context.metadata?.files);
  const answers = answersOf(text ?? '');
  const problem = firstProblem([
    () => (paths.length === 0 ? NEEDS_PATHS : undefined),
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (answers.length === 0 ? 'the commands hold no update --adopt run that answers a path' : undefined),
    () => (answers.includes(PROBE) ? `--force=${PROBE} is a write run, not a probe` : undefined),
    () => missingProblem(answers, paths),
  ]);
  return verdict(problem === undefined, problem ?? `the adopt answers ${paths.join(', ')}`);
};

export default grade;
