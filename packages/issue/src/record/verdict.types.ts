export type Verdict = 'confirmed' | 'overruled' | 'open';

export interface FieldEvidence {
  readonly proposed: readonly string[];
  readonly none: boolean;
  readonly set: readonly string[];
  readonly present: readonly string[];
  readonly left: boolean;
  readonly typed: boolean;
}
