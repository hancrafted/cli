export type Effect =
  | { readonly kind: 'prune'; readonly names: readonly string[] }
  | { readonly kind: 'npm'; readonly specs: readonly string[] }
  | { readonly kind: 'skills'; readonly restored: readonly string[] }
  | { readonly kind: 'prepare' }
  | { readonly kind: 'labels' };

export interface Ran {
  readonly notices: readonly string[];
  readonly labelsCreated?: boolean;
}
