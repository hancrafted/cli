import type { Clock, CpuTimes, EpochMilliseconds, Machine } from '@hancrafted/kernel';

import { idleFraction } from './timeout-scale.pure.ts';

const FRESH_SAMPLE_MILLISECONDS = 200;
const REUSE_MILLISECONDS = 1_000;
const LONGEST_WINDOW_MILLISECONDS = 5_000;

interface Reading {
  readonly times: readonly CpuTimes[];
  readonly at: EpochMilliseconds;
  readonly idle: number;
}

export function idleMeter({ clock, machine }: { clock: Clock; machine: Machine }): () => Promise<number> {
  let reading: Reading | undefined;
  let measuring: Promise<number> | undefined;
  const measureFresh = async (): Promise<number> => {
    const before = machine.cpuTimes();
    await clock.sleep(FRESH_SAMPLE_MILLISECONDS);
    const after = machine.cpuTimes();
    reading = { times: after, at: clock.now(), idle: idleFraction(before, after) };
    return reading.idle;
  };
  return async () => {
    const age = reading === undefined ? Infinity : clock.now() - reading.at;
    if (reading !== undefined && age < REUSE_MILLISECONDS) return reading.idle;
    if (reading !== undefined && age <= LONGEST_WINDOW_MILLISECONDS) {
      const times = machine.cpuTimes();
      reading = { times, at: clock.now(), idle: idleFraction(reading.times, times) };
      return reading.idle;
    }
    measuring ??= measureFresh().finally(() => {
      measuring = undefined;
    });
    return measuring;
  };
}
