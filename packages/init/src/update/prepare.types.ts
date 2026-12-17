import type { HooksPath } from '../detect/facts.types.ts';
import type { Effect } from './effects.types.ts';

export interface PrepareState {
  readonly hooksPath: HooksPath | undefined;
  readonly folder: string;
  readonly huskyOff: boolean;
  readonly check: boolean;
}

export interface PreparePlan {
  readonly effects: Effect[];
  readonly notes: string[];
}
