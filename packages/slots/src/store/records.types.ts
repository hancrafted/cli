import type { EpochMilliseconds, LeaseId, LeaseOwner, SlotRequest } from '@hancrafted/kernel';

export interface Holding {
  readonly kind: 'cpu';
  readonly cpu: number;
}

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
