import type { TicketState } from './ticket.types.ts';
import type { TicketEvent, Tracker } from './tracker.types.ts';

export interface TicketReader {
  state(id: string): Promise<TicketState>;
  events(id: string): Promise<readonly TicketEvent[]>;
  leftOver(): readonly string[];
  stoppedBy(): number;
}

export interface EventsOfTicket {
  readonly updatedAt: string;
  readonly events: readonly TicketEvent[];
}

export interface KeptEvents {
  read(id: string): EventsOfTicket | undefined;
  save(id: string, item: EventsOfTicket): void;
}

export interface ReaderPorts {
  readonly tracker: Pick<Tracker, 'states' | 'read' | 'eventsWithChanges'>;
  readonly kept: KeptEvents;
  readonly mostCalls?: number;
}
