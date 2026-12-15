import type { Entry } from './reconcile.types.ts';

export type Fit = 'match' | 'differs' | 'missing';

export interface Fitted {
  readonly entry: Entry;
  readonly fit: Fit;
}

export interface AdoptReport {
  readonly lines: readonly string[];
  readonly match: number;
  readonly differs: number;
  readonly missing: number;
  readonly answer: number;
}
