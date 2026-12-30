import type { Tally } from './score.types.ts';

export interface Wrong {
  readonly id: string;
  readonly expected: readonly string[];
  readonly named: readonly string[];
  readonly reason: string;
  readonly quote: string;
  readonly problem?: string;
}

export interface Caught {
  readonly field: string;
  readonly values: readonly string[];
  readonly scorer: Tally['scorer'];
  readonly caught: number;
  readonly outOf: number;
  readonly missed: readonly Wrong[];
  readonly falseAlarms: readonly Wrong[];
  readonly met: boolean;
}
