import type { SkillActs } from './skill-comment.types.ts';
import type { TicketState } from './ticket.types.ts';
import type { TicketEvent, Tracker } from './tracker.types.ts';

export interface TicketReader {
  state(id: string): Promise<TicketState>;
  events(id: string): Promise<readonly TicketEvent[]>;
  skillActs(id: string): Promise<SkillActs>;
  leftOver(): readonly string[];
  stoppedBy(): number;
}

export interface ReadAt {
  readonly updatedAt: string;
}

export interface EventsOfTicket extends ReadAt {
  readonly events: readonly TicketEvent[];
}

export interface SkillActsOfTicket extends ReadAt {
  readonly acts: SkillActs;
}

export interface Kept<Item extends ReadAt> {
  read(id: string): Item | undefined;
  save(id: string, item: Item): void;
}

export interface KeptReads {
  readonly events: Kept<EventsOfTicket>;
  readonly skillActs: Kept<SkillActsOfTicket>;
}

export interface ReaderPorts {
  readonly tracker: Pick<Tracker, 'states' | 'read' | 'eventsWithChanges' | 'mayWrite'>;
  readonly kept: KeptReads;
  readonly mostCalls?: number;
}
