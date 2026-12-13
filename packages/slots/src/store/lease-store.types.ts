import type { LeaseRecord, TicketRecord } from '../pool/pool.types.ts';

export interface LeaseStore {
  leases(): LeaseRecord[];
  tickets(): TicketRecord[];
  putLease(record: LeaseRecord): void;
  putTicket(record: TicketRecord): void;
  hasLease(id: string): boolean;
  removeLease(id: string): void;
  removeTicket(id: string): void;
}
