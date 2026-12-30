import type { TriageConfig } from '../config/config.types.ts';
import type { Act, Weighed } from './move.types.ts';

export interface MoveQuestion {
  readonly config: TriageConfig;
  readonly to: string;
  readonly from: number;
  readonly move?: string;
}

export interface Turn extends MoveQuestion {
  readonly act: Act;
  readonly before: readonly Act[];
}

export type Found = Pick<Weighed, 'weight' | 'what'>;

export type Rules = Readonly<Record<Act['kind'], (turn: Turn) => Found | undefined>>;
