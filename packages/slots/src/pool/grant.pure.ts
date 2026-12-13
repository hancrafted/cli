import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { Conditions, Grant, Holding, LeaseRecord, Resource, Standing, TicketRecord } from './pool.types.ts';

interface Free {
  readonly cpu: number;
  readonly idleCores: number;
  readonly held: ReadonlySet<Resource>;
  readonly cpuTicketWaits: boolean;
}

const MINIMUM_CPU = 1;

const CLASS_RANK: Readonly<Record<SlotPriority, number>> = { push: 0, commit: 1, other: 2 };

function classRank(request: SlotRequest): number {
  return CLASS_RANK[request.kind === 'cpu' ? priorityOf(request) : 'other'];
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

const PUSH_RESERVE_CEILING = 2;
const SLOTS_PER_RESERVED_SLOT = 6;

export function pushReserve(capacity: number): number {
  return Math.min(PUSH_RESERVE_CEILING, Math.floor(capacity / SLOTS_PER_RESERVED_SLOT));
}

function priorityOf(request: Extract<SlotRequest, { kind: 'cpu' }>): SlotPriority {
  return request.priority ?? 'other';
}

function cpuStartable(
  request: Extract<SlotRequest, { kind: 'cpu' }>,
  free: Free,
  capacity: number,
): Holding | undefined {
  const push = priorityOf(request) === 'push';
  const reserved = push ? 0 : pushReserve(capacity);
  const minimum = Math.max(Math.min(request.minimum, request.maximum, capacity - reserved), MINIMUM_CPU);
  const ceiling = push || free.cpu === capacity ? Math.max(free.idleCores, minimum) : free.idleCores;
  const cpu = Math.min(request.maximum, free.cpu - reserved, ceiling);
  return cpu >= minimum ? { kind: 'cpu', cpu } : undefined;
}

function startable(request: SlotRequest, free: Free, capacity: number): Holding | undefined {
  if (request.kind === 'exclusive') {
    return free.held.has(request.resource) ? undefined : { kind: 'exclusive', resource: request.resource };
  }
  return free.cpuTicketWaits ? undefined : cpuStartable(request, free, capacity);
}

export function heldAs(request: SlotRequest, holding: Holding): SlotRequest {
  if (holding.kind === 'exclusive') return { kind: 'exclusive', resource: holding.resource };
  const priority = request.kind === 'cpu' && request.priority !== undefined ? { priority: request.priority } : {};
  return { kind: 'cpu', minimum: holding.cpu, maximum: holding.cpu, ...priority };
}

export function decide(standing: Standing, conditions: Conditions): Grant[] {
  let free = freeAfter(standing.leases, conditions);
  const grants: Grant[] = [];
  for (const ticket of [...standing.queue].sort(serviceOrder)) {
    const holding = startable(ticket.request, free, conditions.capacity);
    if (holding === undefined) free = passOver(free, ticket.request);
    else {
      grants.push({ ticket, holding });
      free = take(free, holding);
    }
  }
  return grants;
}
