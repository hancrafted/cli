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

export type StandInCloser =
  | { readonly __typename: 'PullRequest'; readonly number: number; readonly mergedAt: string }
  | { readonly __typename: 'Commit'; readonly oid: string };

interface StandInClosing {
  readonly ticket: number;
  readonly createdAt: string;
  readonly closer: StandInCloser | null;
}

interface StandInLink {
  readonly ticket: number;
  readonly number: number;
  readonly mergedAt: string;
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
  readonly closings: StandInClosing[];
  readonly links: StandInLink[];
  tip: string;
  clock: () => number;
  happened(on: StandInTicket, what: Happening): void;
  say(on: StandInTicket, author: string, body: string): number;
}

export interface LabelChange {
  readonly add: readonly string[];
  readonly remove: readonly string[];
}
