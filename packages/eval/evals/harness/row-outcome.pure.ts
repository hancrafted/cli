import type { Outcome, RunRow } from './run-rows.types.ts';

export function rowOutcome(row: RunRow): Outcome {
  if (!row.success) return 'fail';
  const weighted = row.graders.filter((grader) => !grader.informational);
  const counting = weighted.length > 0 ? weighted : row.graders;
  const allNotGraded = counting.length > 0 && counting.every((grader) => grader.outcome === 'not-graded');
  return allNotGraded ? 'not-graded' : 'pass';
}
