import type { CpuTimes, EpochMilliseconds, Ports } from '@hancrafted/kernel';
import { idleFraction } from './load.pure.ts';

const FIRST_SAMPLE_MILLISECONDS = 200;
const WINDOW_MILLISECONDS = 1_000;

interface Window {
  readonly times: readonly CpuTimes[];
  readonly at: EpochMilliseconds;
  readonly idle: number;
}

export function loadMeter({ clock, machine }: Pick<Ports, 'clock' | 'machine'>): () => Promise<number> {
  let window: Window | undefined;
  let firstSample: Promise<void> | undefined;
  const measureFirst = async (): Promise<void> => {
    const before = machine.cpuTimes();
    await clock.sleep(FIRST_SAMPLE_MILLISECONDS);
    const after = machine.cpuTimes();
    window = { times: after, at: clock.now(), idle: idleFraction(before, after) };
  };
  return async () => {
    firstSample ??= measureFirst();
    await firstSample;
    const current = window as Window;
    if (clock.now() - current.at < WINDOW_MILLISECONDS) return current.idle;
    const times = machine.cpuTimes();
    window = { times, at: clock.now(), idle: idleFraction(current.times, times) };
    return window.idle;
  };
}
