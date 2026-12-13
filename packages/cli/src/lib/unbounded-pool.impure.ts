import type { Clock, Lease, LeaseId, Machine, SlotPool } from '@hancrafted/kernel';
import { idleMeter } from './idle-meter.impure.ts';
import { timeoutScaleFor } from './timeout-scale.pure.ts';

export function unboundedPool(ports: { clock: Clock; machine: Machine }): SlotPool {
  const idle = idleMeter(ports);
  let granted = 0;
  return {
    async acquire(request) {
      granted += 1;
      const id = `unbounded-${granted}` as LeaseId;
      const timeoutScale = ports.machine.continuousIntegration ? 1 : timeoutScaleFor(await idle());
      const lease: Lease = {
        id,
        cpu: request.kind === 'cpu' ? request.maximum : 0,
        timeoutScale,
        environment: {},
        release: () => undefined,
      };
      return lease;
    },
    snapshot: () => ({ bounded: false, capacity: ports.machine.cores, holders: [], waiting: [] }),
  };
}
