import type { TicketState } from './ticket.types.ts';
import type { TicketEvent } from './tracker.types.ts';

export interface TicketReader {
  state(id: string): Promise<TicketState>;
  events(id: string): Promise<readonly TicketEvent[]>;
}
