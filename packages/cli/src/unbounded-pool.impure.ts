import type { Clock, Lease, LeaseId, Machine, SlotPool } from '@hancrafted/kernel';
import { idleFraction, timeoutScaleFor } from './timeout-scale.pure.ts';

const SAMPLE_MILLISECONDS = 200;

async function measureTimeoutScale({ clock, machine }: { clock: Clock; machine: Machine }): Promise<number> {
  if (machine.variables.CI) return 1;
  const before = machine.cpuTimes();
  await clock.sleep(SAMPLE_MILLISECONDS);
  return timeoutScaleFor(idleFraction(before, machine.cpuTimes()));
}

export function unboundedPool(ports: { clock: Clock; machine: Machine }): SlotPool {
  let timeoutScale: Promise<number> | undefined;
  let granted = 0;
  return {
    async acquire(request) {
      timeoutScale ??= measureTimeoutScale(ports);
      granted += 1;
      const lease: Lease = {
        id: `unbounded-${granted}` as LeaseId,
        cpu: request.kind === 'cpu' ? request.maximum : 0,
        timeoutScale: await timeoutScale,
        environment: {},
        release: () => undefined,
      };
      return lease;
    },
    snapshot: () => ({ bounded: false, capacity: ports.machine.cores, holders: [], waiting: [] }),
  };
}
