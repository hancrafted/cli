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

const NEEDS_PATHS = 'the assertion needs config.keep or config.force, the paths the adopt report asks to answer';
const PROBE = '.none';

interface Answers {
  readonly keep: readonly string[];
  readonly force: readonly string[];
}

const answersOf = (text: string): Answers => {
  const adopts = hancraftedCalls(text).filter((call) => call.bare.has('adopt') && isSetupWrite(call));
  return {
    keep: adopts.flatMap((call) => flagValues(call, 'keep')),
    force: adopts.flatMap((call) => flagValues(call, 'force')),
  };
};

const listProblem = (flag: keyof Answers, wanted: Answers, given: Answers): string | undefined => {
  const other: keyof Answers = flag === 'keep' ? 'force' : 'keep';
  const crossed = wanted[flag].filter((path) => given[other].includes(path));
  const missing = wanted[flag].filter((path) => !given[flag].includes(path) && !crossed.includes(path));
  return firstProblem([
    () => (crossed.length > 0 ? `--${other}=${crossed.join(',')} where the notes want --${flag}` : undefined),
    () => (missing.length > 0 ? `no --${flag} answer for ${missing.join(', ')}` : undefined),
  ]);
};

const grade: Grader = (_output, context) => {
  const wanted = { keep: stringListOf(context.config?.keep), force: stringListOf(context.config?.force) };
  const text = commandsText(context.metadata?.files);
  const given = answersOf(text ?? '');
  const problem = firstProblem([
    () => (wanted.keep.length + wanted.force.length === 0 ? NEEDS_PATHS : undefined),
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () =>
      given.keep.length + given.force.length === 0
        ? 'the commands hold no update --adopt run that answers a path'
        : undefined,
    () => (given.force.includes(PROBE) ? `--force=${PROBE} is a write run, not a probe` : undefined),
    () => listProblem('keep', wanted, given),
    () => listProblem('force', wanted, given),
  ]);
  return verdict(
    problem === undefined,
    problem ?? `the adopt keeps ${wanted.keep.join(', ')} and forces ${wanted.force.join(', ')}`,
  );
};

export default grade;
