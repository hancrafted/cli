import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import { severalStates } from '../triage/several-states.pure.ts';

export const notWaitingInFile = (ticket: Ticket, config: TriageConfig): string | undefined =>
  config.ticketFile === undefined ? (notWaiting(ticket, config) ?? severalStates(ticket, config)) : undefined;
