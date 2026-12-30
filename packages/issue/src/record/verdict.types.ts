import type { Basis } from './decision.types.ts';

export type Version = Pick<Basis, 'agent' | 'model' | 'effort' | 'skillHash' | 'fieldsHash'>;

export type Verdict = 'confirmed' | 'overruled' | 'open' | 'unknown';

export interface FieldEvidence {
  readonly proposed: readonly string[];
  readonly none: boolean;
  readonly ours: readonly string[];
  readonly gone: readonly string[];
  readonly perhapsGone: readonly string[];
  readonly present: readonly string[];
  readonly left: boolean;
  readonly typed: boolean;
}

export interface PartVerdict {
  readonly decision: string;
  readonly ticket: string;
  readonly part: string;
  readonly version: Version;
  readonly time: string;
  readonly verdict: Verdict;
  readonly why?: string;
  readonly fields?: Readonly<Record<string, Verdict>>;
  readonly setLabels?: boolean;
  readonly actedAt?: number;
  readonly unread?: true;
}
