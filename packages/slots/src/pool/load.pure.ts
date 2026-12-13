import type { CpuTimes } from '@hancrafted/kernel';

const IDLE_FLOOR = 0.01;
const IDLE_DEADBAND = 1.5;

export function idleFraction(before: readonly CpuTimes[], after: readonly CpuTimes[]): number {
  let idle = 0;
  let total = 0;
  after.forEach((now, index) => {
    const then = before[index] ?? { idle: 0, busy: 0 };
    const idleDelta = now.idle - then.idle;
    idle += idleDelta;
    total += idleDelta + (now.busy - then.busy);
  });
  return total > 0 ? idle / total : 1;
}

export function timeoutScaleFor(idle: number): number {
  return Math.max(1 / Math.max(idle, IDLE_FLOOR) / IDLE_DEADBAND, 1);
}
