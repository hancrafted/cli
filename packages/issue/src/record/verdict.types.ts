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
