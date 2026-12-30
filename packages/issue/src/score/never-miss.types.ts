import type { Correction, Tally } from './score.types.ts';

export interface Wrong {
  readonly id: string;
  readonly expected: readonly string[];
  readonly named: readonly string[];
  readonly reason: string;
  readonly quote: string;
  readonly problem?: string;
}

export interface Removed extends Wrong {
  readonly correction: Pick<Correction, 'reason' | 'by'>;
}

export interface CountedMisses {
  readonly caught: number;
  readonly outOf: number;
  readonly missed: readonly Wrong[];
  readonly falseAlarms: readonly Wrong[];
}

export interface Caught {
  readonly field: string;
  readonly value: string;
  readonly scorer: Tally['scorer'];
  readonly before: CountedMisses;
  readonly after: CountedMisses;
  readonly removed: readonly Removed[];
  readonly notRun: readonly string[];
  readonly met: boolean;
}
