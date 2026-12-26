import type { IndexRefusal } from '../../../response-contract/index.ts';

export type TargetRefused = { readonly kind: 'refused' } & Readonly<IndexRefusal>;

export type TargetRead = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'absent' } | TargetRefused;

export type TargetStep = { readonly kind: 'found' } | { readonly kind: 'absent' } | TargetRefused;

export interface TargetChange {
  readonly path: string;
  readonly before: string | undefined;
  readonly after: string;
}
