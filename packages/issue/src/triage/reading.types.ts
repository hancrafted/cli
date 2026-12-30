import type { Ticket } from '../ticket/ticket.types.ts';

export interface Reading {
  readonly ticket: Ticket;
  readonly sent: Ticket;
  readonly leftOutComments: number;
  readonly reasonsMayBePublished: boolean;
}
