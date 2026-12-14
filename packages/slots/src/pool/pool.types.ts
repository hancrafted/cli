import type { Holding, LeaseRecord, TicketRecord } from '../store/records.types.ts';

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
