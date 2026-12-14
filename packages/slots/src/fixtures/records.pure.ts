import type {
  AbsolutePath,
  EpochMilliseconds,
  LeaseId,
  LeaseOwner,
  SlotPriority,
  SlotRequest,
} from '@hancrafted/kernel';
import type { LeaseRecord, TicketRecord } from '../store/records.types.ts';

type Fields<T> = Partial<Omit<T, 'id'>> & { readonly id?: string };

export const owner: LeaseOwner = { repo: '/repo' as AbsolutePath, worktree: '/repo' as AbsolutePath, label: 'test' };

export const at = (milliseconds: number): EpochMilliseconds => milliseconds as EpochMilliseconds;

export function cpu(minimum: number, maximum: number, priority?: SlotPriority): SlotRequest {
  return priority === undefined ? { kind: 'cpu', minimum, maximum } : { kind: 'cpu', minimum, maximum, priority };
}

export const port = (number: number): SlotRequest => ({ kind: 'exclusive', resource: `port:${number}` });

export function leaseRecord({ id = 'lease', ...fields }: Fields<LeaseRecord> = {}): LeaseRecord {
  const base = { pid: 1, owner, holding: { kind: 'cpu', cpu: 1 }, grantedAt: at(0), heartbeatAt: at(0) } as const;
  return { ...base, ...fields, id: id as LeaseId };
}

export function ticketRecord({ id = 'ticket', ...fields }: Fields<TicketRecord> = {}): TicketRecord {
  const base = { pid: 1, owner, request: cpu(1, 1), createdAt: at(0), heartbeatAt: at(0) };
  return { ...base, ...fields, id: id as LeaseId };
}
