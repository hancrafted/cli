import type { PoolSnapshot } from '@hancrafted/kernel';
import { arrivalOrder } from './grant.pure.ts';
import type { Standing } from './pool.types.ts';

export function snapshotOf(standing: Standing, capacity: number): PoolSnapshot {
  const holders = [...standing.leases]
    .sort((left, right) => left.grantedAt - right.grantedAt || left.id.localeCompare(right.id))
    .map(({ id, owner, holding }) =>
      holding.kind === 'cpu' ? { id, owner, cpu: holding.cpu } : { id, owner, cpu: 0, resource: holding.resource },
    );
  const waiting = [...standing.queue].sort(arrivalOrder).map(({ owner, request }) => ({ owner, request }));
  return { bounded: true, capacity, holders, waiting };
}
