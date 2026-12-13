import type { Clock, EpochMilliseconds } from '@hancrafted/kernel';

export const nodeClock = {
  now: () => Date.now() as EpochMilliseconds,
  sleep: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
  repeat(milliseconds, task) {
    const timer = setInterval(task, milliseconds);
    timer.unref();
    return () => clearInterval(timer);
  },
} satisfies Clock;
