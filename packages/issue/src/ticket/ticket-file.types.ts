import type { TicketFileMapping } from '../config/config.types.ts';
import type { Ticket, TicketSource } from './ticket.types.ts';

export interface FileFormat {
  readonly mapping?: TicketFileMapping;
  readonly waitingLabel: string;
}

export type FileEntry = { readonly id: string } & ({ readonly ticket: Ticket } | { readonly problem: string });

export interface FileSource extends TicketSource {
  entries(): readonly FileEntry[];
}
