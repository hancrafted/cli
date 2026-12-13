import type { EpochMilliseconds, LeaseId, LeaseOwner, SlotRequest } from '@hancrafted/kernel';

export type Resource = Extract<SlotRequest, { kind: 'exclusive' }>['resource'];

export type Holding =
  | { readonly kind: 'cpu'; readonly cpu: number }
  | { readonly kind: 'exclusive'; readonly resource: Resource };

export interface LeaseRecord {
  readonly id: LeaseId;
  readonly pid: number;
  readonly owner: LeaseOwner;
  readonly holding: Holding;
  readonly grantedAt: EpochMilliseconds;
  readonly heartbeatAt: EpochMilliseconds;
}

export interface TicketRecord {
  readonly id: LeaseId;
  readonly pid: number;
  readonly owner: LeaseOwner;
  readonly request: SlotRequest;
  readonly createdAt: EpochMilliseconds;
  readonly heartbeatAt: EpochMilliseconds;
}

export interface Standing {
  readonly leases: readonly LeaseRecord[];
  readonly queue: readonly TicketRecord[];
}

export interface Grant {
  readonly ticket: TicketRecord;
  readonly holding: Holding;
}

export interface Conditions {
  readonly capacity: number;
  readonly cores: number;
  readonly idle: number;
}

export interface MutexOwner {
  readonly pid: number;
  readonly acquiredAt: EpochMilliseconds;
  readonly token: string | undefined;
}

export interface MutexState {
  readonly owner: MutexOwner | undefined;
  readonly modifiedAt: EpochMilliseconds | undefined;
  readonly alive: boolean;
}
