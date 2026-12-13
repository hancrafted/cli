import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { Conditions, Holding, LeaseRecord, Resource, Standing, TicketRecord } from './pool.types.ts';

interface Free {
  readonly cpu: number;
  readonly idleCores: number;
  readonly held: ReadonlySet<Resource>;
  readonly cpuTicketWaits: boolean;
}

const MINIMUM_CPU = 1;

const CLASS_RANK: Readonly<Record<SlotPriority, number>> = { push: 0, commit: 1, other: 2 };

function classRank(request: SlotRequest): number {
  return CLASS_RANK[(request.kind === 'cpu' ? request.priority : undefined) ?? 'other'];
}

export function serviceOrder(left: TicketRecord, right: TicketRecord): number {
  return (
    classRank(left.request) - classRank(right.request) ||
    left.createdAt - right.createdAt ||
    left.id.localeCompare(right.id)
  );
}

function freeAfter(leases: readonly LeaseRecord[], conditions: Conditions): Free {
  const held = new Set<Resource>();
  let cpu = conditions.capacity;
  for (const { holding } of leases) {
    if (holding.kind === 'cpu') cpu -= holding.cpu;
    else held.add(holding.resource);
  }
  return { cpu, idleCores: Math.floor(conditions.cores * conditions.idle), held, cpuTicketWaits: false };
}

function take(free: Free, holding: Holding): Free {
  if (holding.kind === 'cpu') return { ...free, cpu: free.cpu - holding.cpu, idleCores: free.idleCores - holding.cpu };
  return { ...free, held: new Set([...free.held, holding.resource]) };
}

function passOver(free: Free, request: SlotRequest): Free {
  return request.kind === 'cpu' ? { ...free, cpuTicketWaits: true } : free;
}

function minimumOf(request: Extract<SlotRequest, { kind: 'cpu' }>, capacity: number): number {
  return Math.max(Math.min(request.minimum, request.maximum, capacity), MINIMUM_CPU);
}

function startable(request: SlotRequest, free: Free, capacity: number): Holding | undefined {
  if (request.kind === 'exclusive') {
    return free.held.has(request.resource) ? undefined : { kind: 'exclusive', resource: request.resource };
  }
  if (free.cpuTicketWaits) return undefined;
  const minimum = minimumOf(request, capacity);
  const ceiling = free.cpu === capacity ? Math.max(free.idleCores, minimum) : free.idleCores;
  const cpu = Math.min(request.maximum, free.cpu, ceiling);
  return cpu >= minimum ? { kind: 'cpu', cpu } : undefined;
}

export function decide(standing: Standing, ticket: TicketRecord, conditions: Conditions): Holding | 'wait' {
  let free = freeAfter(standing.leases, conditions);
  for (const candidate of [...standing.queue].sort(serviceOrder)) {
    const holding = startable(candidate.request, free, conditions.capacity);
    if (candidate.id === ticket.id) return holding ?? 'wait';
    free = holding === undefined ? passOver(free, candidate.request) : take(free, holding);
  }
  throw new Error(`ticket ${ticket.id} is not in the queue it is decided on`);
}
