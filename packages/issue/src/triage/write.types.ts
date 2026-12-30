import type { MoveMade } from '../evidence/move.types.ts';
export type WriteTarget = { readonly kind: 'labels' } | { readonly kind: 'move'; readonly to: string };

export type LabelState = 'add' | 'shown' | 'present' | 'earlier' | 'overruled' | 'unknown' | 'none';

export interface FieldLabels {
  readonly field: string;
  readonly proposed: readonly string[];
  readonly kept: readonly string[];
  readonly state: LabelState;
}

export interface LabelPlan {
  readonly add: readonly string[];
  readonly fields: readonly FieldLabels[];
}

export interface Written {
  readonly comment?: 'created' | 'updated';
  readonly ownComments?: number;
  readonly labels: readonly string[] | 'unknown';
  readonly move?: MoveMade;
}
