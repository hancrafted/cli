import type { Lease, SlotPriority, SlotRequest } from '@hancrafted/kernel';

import type { Holding, LeaseRecord, TicketRecord } from '../store/records.types.ts';
import type { Conditions, Grant, PoolLimits, Standing } from './pool.types.ts';

interface Free {
  readonly cpu: number;
  readonly idleCores: number;
  readonly cpuTicketWaits: boolean;
}

const MINIMUM_CPU = 1;

const CLASS_RANK: Readonly<Record<SlotPriority, number>> = { push: 0, commit: 1, other: 2 };

function classRank(request: SlotRequest): number {
  return CLASS_RANK[priorityOf(request)];
}

export function serviceOrder(left: TicketRecord, right: TicketRecord): number {
  return (
    classRank(left.request) - classRank(right.request) ||
    left.createdAt - right.createdAt ||
    left.id.localeCompare(right.id, undefined, { numeric: true })
  );
}

function freeAfter(leases: readonly LeaseRecord[], conditions: Conditions): Free {
  const cpu = leases.reduce((left, { holding }) => left - holding.cpu, conditions.capacity);
  return { cpu, idleCores: Math.floor(conditions.cores * conditions.idle), cpuTicketWaits: false };
}

function take(free: Free, holding: Holding): Free {
  return { ...free, cpu: free.cpu - holding.cpu, idleCores: free.idleCores - holding.cpu };
}

const SLOTS_PER_RESERVED_SLOT = 6;

export function reserveFor({ capacity, pushReserve }: PoolLimits): number {
  return Math.min(pushReserve, Math.floor(capacity / SLOTS_PER_RESERVED_SLOT));
}

function priorityOf(request: SlotRequest): SlotPriority {
  return request.priority ?? 'other';
}

function cpuStartable(request: SlotRequest, free: Free, conditions: Conditions): Holding | undefined {
  const { capacity } = conditions;
  const push = priorityOf(request) === 'push';
  const reserved = push ? 0 : reserveFor(conditions);
  const minimum = Math.max(Math.min(request.minimum, request.maximum, capacity - reserved), MINIMUM_CPU);
  const ceiling = push || free.cpu === capacity ? Math.max(free.idleCores, minimum) : free.idleCores;
  const cpu = Math.min(request.maximum, free.cpu - reserved);
  return Math.min(cpu, ceiling) >= minimum ? { kind: 'cpu', cpu } : undefined;
}

function startable(request: SlotRequest, free: Free, conditions: Conditions): Holding | undefined {
  return free.cpuTicketWaits ? undefined : cpuStartable(request, free, conditions);
}

export function loweredMinimum({ minimum: asked }: SlotRequest, { cpu: available }: Holding): Lease['loweredMinimum'] {
  return asked > available ? { asked, available } : undefined;
}

export function heldAs(request: SlotRequest, holding: Holding): SlotRequest {
  return { ...request, maximum: holding.cpu };
}

export function decide(standing: Standing, conditions: Conditions): Grant[] {
  let free = freeAfter(standing.leases, conditions);
  const grants: Grant[] = [];
  for (const ticket of [...standing.queue].sort(serviceOrder)) {
    const holding = startable(ticket.request, free, conditions);
    if (holding === undefined) free = { ...free, cpuTicketWaits: true };
    else {
      grants.push({ ticket, holding });
      free = take(free, holding);
    }
  }
  return grants;
}
