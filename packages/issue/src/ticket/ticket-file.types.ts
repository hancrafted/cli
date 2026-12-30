import type { Ticket, TicketSource } from './ticket.types.ts';

export type FileEntry = { readonly id: string } & (
  | { readonly ticket: Ticket }
  | { readonly title: string; readonly problem: string }
);

export interface FileSource extends TicketSource {
  entries(): readonly FileEntry[];
}
