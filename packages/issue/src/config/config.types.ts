export type MoveBy = 'triage' | 'human';

export type Choose = 'one' | 'some-or-none' | 'where-it-applies';

export type CloseReason = 'completed' | 'not planned';

export type Conclusion = 'solved' | 'gone' | 'ready' | 'otherwise';

export interface StateConfig {
  readonly label?: string;
  readonly meaning: string;
  readonly closes?: CloseReason;
  readonly when?: Conclusion;
  readonly moves: Readonly<Record<string, MoveBy>>;
}

export interface ValueConfig {
  readonly meaning: string;
  readonly example: string;
}

export interface FieldConfig {
  readonly meaning: string;
  readonly choose: Choose;
  readonly labelPrefix?: string;
  readonly values: Readonly<Record<string, ValueConfig>>;
}

export interface TrackerConfig {
  readonly kind: 'github';
  readonly repository: string;
}

export interface WriteRights {
  readonly comment: boolean;
  readonly labels: boolean;
  readonly close: boolean;
  readonly description: boolean;
}

export type PartStep = 1 | 2;

export interface PartConfig {
  readonly fields?: readonly string[];
  readonly moves?: readonly string[];
  readonly step: PartStep;
  readonly since?: string;
  readonly after?: readonly string[];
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
}

export type ParsedConfig =
  | { readonly kind: 'parsed'; readonly config: TriageConfig }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };
