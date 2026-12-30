import type { Clock } from '@hancrafted/kernel';
import type { Budget, Waiting } from './workshop.types.ts';

const TICK_MILLISECONDS = 1000;

export function waitingTime(clock: Clock): Waiting {
  let ended = 0;
  let since: number | undefined;
  return {
    milliseconds: () => ended + (since === undefined ? 0 : clock.now() - since),
    async during(work) {
      since = clock.now();
      try {
        return await work;
      } finally {
        ended += clock.now() - since;
        since = undefined;
      }
    },
  };
}

export function budgetWithoutWaiting(clock: Clock, waiting: Waiting): Budget {
  const startedAt = clock.now();
  const spentSince = (start: number, waitedBefore: number): number =>
    clock.now() - start - (waiting.milliseconds() - waitedBefore);
  return {
    spentMilliseconds: () => spentSince(startedAt, 0),
    clock: {
      ...clock,
      repeat(milliseconds, task) {
        const start = clock.now();
        const waitedBefore = waiting.milliseconds();
        const tick = () => {
          if (spentSince(start, waitedBefore) >= milliseconds) task();
        };
        return clock.repeat(Math.min(TICK_MILLISECONDS, milliseconds), tick);
      },
    },
  };
}
