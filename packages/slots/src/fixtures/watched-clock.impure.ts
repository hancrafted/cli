import type { Clock } from '@hancrafted/kernel';

const FUSE_SLEEPS = 5_000;

export function watched<P extends { readonly clock: Clock }>(ports: P, onSleep: () => void): P {
  let sleeps = 0;
  const sleep = async (milliseconds: number): Promise<void> => {
    sleeps += 1;
    if (sleeps > FUSE_SLEEPS) throw new Error('waited without end');
    await ports.clock.sleep(milliseconds);
    onSleep();
  };
  return { ...ports, clock: { ...ports.clock, sleep } };
}

export function after(clock: Clock, milliseconds: number, action: () => void): () => void {
  const due = clock.now() + milliseconds;
  let done = false;
  return () => {
    if (done || clock.now() < due) return;
    done = true;
    action();
  };
}
