import type { Action, Answers, Label } from '../plan/plan.types.ts';
import type { Manifest } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';

export interface Setup {
  readonly answers: Answers;
  readonly lines: readonly string[];
  readonly rewrite: readonly PartKey[];
}

export interface ShippedPlan {
  readonly parts: Part[];
  readonly actions: readonly Action[];
  readonly labels: readonly Label[];
  readonly handedOff: ReadonlySet<PartKey>;
}

export interface Base {
  readonly manifest: Manifest;
  readonly lines: readonly string[];
}
