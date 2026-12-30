import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { OwnComments, TicketSource, TicketState } from './ticket.types.ts';

export interface CommentWrite {
  readonly action: 'created' | 'updated';
  readonly ownComments: number;
}

export interface TicketEvent {
  readonly kind: 'closed' | 'reopened' | 'labeled' | 'unlabeled';
  readonly at: number;
  readonly label?: string;
  readonly reason?: string;
  readonly actor?: string;
  readonly change?: Change;
}

export interface Change {
  readonly name: string;
  readonly at: number;
}

export interface LabelMove {
  readonly add: string;
  readonly remove: string;
}

export type CloseAs = 'completed' | 'not planned';

export interface Tracker extends TicketSource {
  readonly repository: string;
  waiting(label: string): Promise<readonly string[]>;
  mayWrite(author: string): Promise<boolean>;
  labels(): Promise<readonly string[]>;
  comment(id: string, text: string, own: OwnComments): Promise<CommentWrite>;
  addLabels(id: string, labels: readonly string[]): Promise<void>;
  events(id: string): Promise<readonly TicketEvent[]>;
  eventsWithChanges(id: string): Promise<readonly TicketEvent[]>;
  states(): Promise<readonly TicketState[]>;
  tip(): Promise<string>;
  moveLabel(id: string, move: LabelMove): Promise<void>;
  close(id: string, reason: CloseAs): Promise<void>;
}

export type TrackerPorts = Pick<Ports, 'machine'> & { readonly proc: Pick<Ports['proc'], 'run'> };

export interface TrackerPlace {
  readonly repository: string;
  readonly cwd: AbsolutePath;
}

export type MakeTracker = (ports: TrackerPorts, place: TrackerPlace) => Tracker;
