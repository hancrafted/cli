import type { CheckLimit } from '@hancrafted/kernel';

const LONGEST_TIMER_MILLISECONDS = 2 ** 31 - 1;

const NO_NUMBER = 'the time for a check is no number';

export function timeForCheck(limit?: CheckLimit): number {
  const milliseconds = limit?.milliseconds ?? LONGEST_TIMER_MILLISECONDS;
  if (Number.isNaN(milliseconds)) throw new Error(NO_NUMBER);
  return Math.min(milliseconds, LONGEST_TIMER_MILLISECONDS);
}
