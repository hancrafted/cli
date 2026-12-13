import type { SlotRequest } from '@hancrafted/kernel';
import type { Conditions, Holding, LeaseRecord, Resource, Standing, TicketRecord } from './pool.types.ts';

interface Free {
  readonly cpu: number;
  readonly held: ReadonlySet<Resource>;
}

const MINIMUM_CPU = 1;

export function arrivalOrder(left: TicketRecord, right: TicketRecord): number {
  return left.createdAt - right.createdAt || left.id.localeCompare(right.id);
}

function freeAfter(leases: readonly LeaseRecord[], capacity: number): Free {
  const held = new Set<Resource>();
  let cpu = capacity;
  for (const { holding } of leases) {
    if (holding.kind === 'cpu') cpu -= holding.cpu;
    else held.add(holding.resource);
  }
  return { cpu, held };
}

function take(free: Free, holding: Holding): Free {
  if (holding.kind === 'cpu') return { ...free, cpu: free.cpu - holding.cpu };
  return { ...free, held: new Set([...free.held, holding.resource]) };
}

function minimumOf(request: Extract<SlotRequest, { kind: 'cpu' }>, capacity: number): number {
  return Math.max(Math.min(request.minimum, request.maximum, capacity), MINIMUM_CPU);
}

function startable(request: SlotRequest, free: Free, conditions: Conditions): Holding | undefined {
  if (request.kind === 'exclusive') {
    return free.held.has(request.resource) ? undefined : { kind: 'exclusive', resource: request.resource };
  }
  const minimum = minimumOf(request, conditions.capacity);
  const loadCeiling = Math.floor(conditions.cores * conditions.idle);
  const ceiling = free.cpu === conditions.capacity ? Math.max(loadCeiling, minimum) : loadCeiling;
  const cpu = Math.min(request.maximum, free.cpu, ceiling);
  return cpu >= minimum ? { kind: 'cpu', cpu } : undefined;
}

function reservationOf(request: SlotRequest, capacity: number): number {
  return request.kind === 'cpu' ? minimumOf(request, capacity) : 0;
}

function admissible(holding: Holding | undefined, reserved: number | undefined, free: Free): Holding | undefined {
  if (holding === undefined || reserved === undefined || holding.kind === 'exclusive') return holding;
  return free.cpu - holding.cpu >= reserved ? holding : undefined;
}

export function decide(standing: Standing, ticket: TicketRecord, conditions: Conditions): Holding | 'wait' {
  let free = freeAfter(standing.leases, conditions.capacity);
  let reserved: number | undefined;
  for (const candidate of [...standing.queue].sort(arrivalOrder)) {
    const holding = admissible(startable(candidate.request, free, conditions), reserved, free);
    if (candidate.id === ticket.id) return holding ?? 'wait';
    if (holding !== undefined) free = take(free, holding);
    else reserved ??= reservationOf(candidate.request, conditions.capacity);
  }
  return 'wait';
}
