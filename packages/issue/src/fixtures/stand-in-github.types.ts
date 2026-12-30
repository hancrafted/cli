export interface StandInComment {
  id: number;
  author: string;
  body: string;
}

export interface StandInTicket {
  number: number;
  title: string;
  body: string;
  labels: string[];
  open: boolean;
  pullRequest: boolean;
  createdAt: string;
  author: string;
  comments: StandInComment[];
}

export interface StandInState {
  readonly tickets: Map<number, StandInTicket>;
  readonly permissions: Map<string, string>;
  readonly labels: string[];
  readonly writes: string[];
  readonly failures: Set<string>;
  readonly lost: Set<string>;
  readonly stalled: Set<string>;
  readonly before: Map<string, () => unknown>;
  say(on: StandInTicket, author: string, body: string): number;
}
