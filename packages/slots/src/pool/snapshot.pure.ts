import type { PoolSnapshot } from '@hancrafted/kernel';
import { cpuOf, serviceOrder } from './grant.pure.ts';
import type { Standing } from './pool.types.ts';

export function snapshotOf(standing: Standing, capacity: number): PoolSnapshot {
  const holders = [...standing.leases]
    .sort((left, right) => left.grantedAt - right.grantedAt || left.id.localeCompare(right.id))
    .map(({ id, owner, holding }) => ({
      id,
      owner,
      cpu: cpuOf(holding),
      ...(holding.kind === 'exclusive' ? { resource: holding.resource } : {}),
    }));
  const waiting = [...standing.queue].sort(serviceOrder).map(({ owner, request }) => ({ owner, request }));
  return { bounded: true, capacity, holders, waiting };
}
