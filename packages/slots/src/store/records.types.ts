import type { EpochMilliseconds, LeaseId, LeaseOwner, SlotRequest } from '@hancrafted/kernel';

export type Resource = Extract<SlotRequest, { kind: 'exclusive' }>['resource'];

export type Holding =
  | { readonly kind: 'cpu'; readonly cpu: number }
  | { readonly kind: 'exclusive'; readonly resource: Resource };

export interface RecordBase {
  readonly id: LeaseId;
  readonly pid: number;
  readonly owner: LeaseOwner;
  readonly heartbeatAt: EpochMilliseconds;
}

export interface LeaseRecord extends RecordBase {
  readonly holding: Holding;
  readonly grantedAt: EpochMilliseconds;
}

export interface TicketRecord extends RecordBase {
  readonly request: SlotRequest;
  readonly createdAt: EpochMilliseconds;
}
