import type { LeasePools } from './lease-pool.types.ts';
import type { Lease, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { formatInheritedLease, INHERITED_LEASE_VARIABLE } from './inherited-lease.pure.ts';
import type { InheritedLease } from './inherited-lease.types.ts';

function withinParent(request: SlotRequest, parentCpu: number): SlotRequest {
  if (request.kind === 'exclusive') return request;
  const maximum = Math.min(request.maximum, parentCpu);
  return { ...request, minimum: Math.min(request.minimum, maximum), maximum };
}

function nestedPool(inherited: InheritedLease, unbounded: SlotPool): SlotPool {
  return {
    async acquire(request, owner, signal) {
      const lease = await unbounded.acquire(withinParent(request, inherited.cpu), owner, signal);
      return { ...lease, id: inherited.id };
    },
    snapshot: () => unbounded.snapshot(),
  };
}

function exportingEnvironment(pool: SlotPool): SlotPool {
  return {
    async acquire(request, owner, signal): Promise<Lease> {
      const lease = await pool.acquire(request, owner, signal);
      if (lease.cpu === 0) return lease;
      const inherited = formatInheritedLease({ id: lease.id, cpu: lease.cpu });
      return { ...lease, environment: { ...lease.environment, [INHERITED_LEASE_VARIABLE]: inherited } };
    },
    snapshot: () => pool.snapshot(),
  };
}

export function leasePool({ inherited, machine, unbounded }: LeasePools): SlotPool {
  return exportingEnvironment(inherited === undefined ? machine : nestedPool(inherited, unbounded));
}
