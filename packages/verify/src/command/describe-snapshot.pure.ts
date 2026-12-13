import type { PoolSnapshot, SlotRequest } from '@hancrafted/kernel';

function describeRequest(request: SlotRequest): string {
  if (request.kind === 'exclusive') return request.resource;
  return request.minimum === request.maximum ? `${request.minimum} cpu` : `${request.minimum}-${request.maximum} cpu`;
}

export function describeSnapshot(snapshot: PoolSnapshot): string[] {
  if (!snapshot.bounded) return ['slot pool: off, every request gets its maximum at once'];
  const used = snapshot.holders.reduce((total, holder) => total + holder.cpu, 0);
  const holders = snapshot.holders.map(
    (holder) => `  ${holder.resource ?? `${holder.cpu} cpu`}  ${holder.owner.label}  ${holder.owner.worktree}`,
  );
  const waiting = snapshot.waiting.map(
    (waiter) => `  ${describeRequest(waiter.request)}  ${waiter.owner.label}  ${waiter.owner.worktree}`,
  );
  return [
    `slot pool: ${used} of ${snapshot.capacity} cpu slots held`,
    ...(holders.length > 0 ? ['holding:', ...holders] : ['holding: nothing']),
    ...(waiting.length > 0 ? ['waiting:', ...waiting] : ['waiting: nobody']),
  ];
}
