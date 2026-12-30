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
  updatedAt: string;
  closedAt: string | null;
  stateReason: string;
}

export interface Happening {
  readonly event: string;
  readonly name?: string;
  readonly reason?: string;
  readonly actor?: string;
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
  readonly events: Map<number, readonly object[]>;
  tip: string;
  clock: () => number;
  happened(on: StandInTicket, what: Happening): void;
  say(on: StandInTicket, author: string, body: string): number;
}

export interface Change {
  readonly add: readonly string[];
  readonly remove: readonly string[];
}
