import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import {
  COMMANDS_FILE,
  commandsText,
  firstProblem,
  flagValues,
  type HancraftedCall,
  hancraftedCalls,
  isSetupWrite,
  stringListOf,
} from '../../lib/commands.pure.ts';

const NEEDS_PATHS = 'the assertion needs config.paths, the conflict paths the run must take';

const updateWrites = (text: string): HancraftedCall[] =>
  hancraftedCalls(text).filter((call) => call.subcommand === 'update' && isSetupWrite(call));

const takesAll = (call: HancraftedCall, paths: readonly string[]): boolean =>
  paths.every((path) => flagValues(call, 'force').includes(path) && !flagValues(call, 'keep').includes(path));

const bareForce = (writes: readonly HancraftedCall[]): string | undefined => {
  const bare = writes.find((call) => call.bare.has('force'));
  return bare === undefined ? undefined : `a bare --force takes conflicts unread: ${bare.line}`;
};

const grade: Grader = (_output, context) => {
  const paths = stringListOf(context.config?.paths);
  const text = commandsText(context.metadata?.files);
  const writes = updateWrites(text ?? '');
  const problem = firstProblem([
    () => (paths.length === 0 ? NEEDS_PATHS : undefined),
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => bareForce(writes),
    () =>
      writes.some((call) => takesAll(call, paths))
        ? undefined
        : `no update run takes ${paths.join(', ')} with --force=`,
  ]);
  return verdict(problem === undefined, problem ?? `one update run takes ${paths.join(', ')}`);
};

export default grade;
