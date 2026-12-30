import type { TRACKER_KINDS } from './tracker-kinds.pure.ts';

export type TransitionBy = 'triage' | 'human';

export type Choose = 'one' | 'some-or-none' | 'where-it-applies';

export type CloseReason = 'completed' | 'not planned';

export type Conclusion = 'solved' | 'gone' | 'ready' | 'otherwise';

export interface Transition {
  readonly to: string;
  readonly by: TransitionBy;
  readonly guard?: Conclusion;
}

export interface StateConfig {
  readonly label?: string;
  readonly meaning: string;
  readonly closeAs?: CloseReason;
  readonly transitions: readonly Transition[];
}

export interface ValueConfig {
  readonly meaning: string;
  readonly example: string;
  readonly next?: string;
}

export interface FieldConfig {
  readonly meaning: string;
  readonly choose: Choose;
  readonly labelPrefix?: string;
  readonly rules?: readonly string[];
  readonly values: Readonly<Record<string, ValueConfig>>;
}

export type TrackerKind = (typeof TRACKER_KINDS)[number];

export interface TrackerConfig {
  readonly kind: TrackerKind;
  readonly repository: string;
}

export interface WriteRights {
  readonly comment: boolean;
  readonly labels: boolean;
  readonly close: boolean;
  readonly description: boolean;
}

export type PartStep = 1 | 2;

export type ScoreName = 'labels' | 'checks';

export interface BarConfig {
  readonly score?: ScoreName;
  readonly confirmed?: number;
  readonly keeps?: { readonly of: number; readonly least: number };
}

export interface PartConfig {
  readonly bar?: BarConfig;
  readonly fields?: readonly string[];
  readonly transitions?: readonly string[];
  readonly step: PartStep;
  readonly since?: string;
  readonly after?: readonly string[];
}

export interface TicketFileMapping {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly labels?: string;
  readonly comments?: string;
}

export interface TriageConfig {
  readonly tracker?: TrackerConfig;
  readonly waiting: string;
  readonly states: Readonly<Record<string, StateConfig>>;
  readonly fields: Readonly<Record<string, FieldConfig>>;
  readonly parts: Readonly<Record<string, PartConfig>>;
  readonly writes: WriteRights;
  readonly decisions?: readonly string[];
  readonly prepare?: readonly string[];
  readonly list?: readonly string[];
  readonly ticketFile?: TicketFileMapping;
}

export type ParsedConfig =
  | { readonly kind: 'parsed'; readonly config: TriageConfig }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };
