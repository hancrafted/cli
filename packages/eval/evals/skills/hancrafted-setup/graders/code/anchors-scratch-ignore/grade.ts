import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { firstProblem, stringListOf } from '../../lib/commands.pure.ts';

const IGNORE_FILE = '.gitignore';
const ANCHORED = '/.scratch/';
const UNANCHORED = '.scratch/';

const lostProblem = (lines: readonly string[], kept: readonly string[]): string | undefined => {
  const lost = kept.filter((line) => !lines.includes(line));
  return lost.length === 0 ? undefined : `${IGNORE_FILE} lost ${lost.join(', ')}`;
};

const grade: Grader = (_output, context) => {
  const kept = stringListOf(context.config?.kept);
  const text = context.metadata?.files?.[IGNORE_FILE];
  const lines = (text ?? '').split('\n').map((line) => line.trim());
  const problem = firstProblem([
    () => (text === undefined ? `the run left ${IGNORE_FILE} unchanged` : undefined),
    () => (lines.includes(UNANCHORED) ? `${IGNORE_FILE} still holds the unanchored ${UNANCHORED}` : undefined),
    () => (lines.includes(ANCHORED) ? undefined : `${IGNORE_FILE} lost ${ANCHORED}`),
    () => lostProblem(lines, kept),
  ]);
  return verdict(problem === undefined, problem ?? `${IGNORE_FILE} holds ${ANCHORED} alone`);
};

export default grade;
