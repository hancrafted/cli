import type { Timer } from './node-clock.types.ts';
import type { Clock, EpochMilliseconds } from '@hancrafted/kernel';

export function sleepAtLeast(timer: Timer): (milliseconds: number) => Promise<void> {
  return async (milliseconds) => {
    const deadline = timer.now() + milliseconds;
    for (let remaining = milliseconds; remaining > 0; remaining = deadline - timer.now()) {
      await timer.wait(remaining);
    }
  };
}

const timer: Timer = {
  now: () => performance.now(),
  wait: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
};

export const nodeClock = {
  now: () => Date.now() as EpochMilliseconds,
  sleep: sleepAtLeast(timer),
  repeat(milliseconds, task) {
    const interval = setInterval(task, milliseconds);
    interval.unref();
    return () => clearInterval(interval);
  },
} satisfies Clock;
