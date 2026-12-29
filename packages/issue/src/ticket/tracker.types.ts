import type { TicketSource } from './ticket.types.ts';

export interface CommentWrite {
  readonly action: 'created' | 'updated';
  readonly ownComments: number;
}

export interface Tracker extends TicketSource {
  waiting(label: string): Promise<readonly string[]>;
  mayWrite(author: string): Promise<boolean>;
  labels(): Promise<readonly string[]>;
  comment(id: string, text: string): Promise<CommentWrite>;
  addLabels(id: string, labels: readonly string[]): Promise<void>;
}
