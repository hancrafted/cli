import type { Clock, EpochMilliseconds } from '@hancrafted/kernel';

export const nodeClock = {
  now: () => Date.now() as EpochMilliseconds,
  sleep: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
} satisfies Clock;
