export type Effect =
  | { readonly kind: 'prune'; readonly names: readonly string[] }
  | { readonly kind: 'npm'; readonly specs: readonly string[] }
  | { readonly kind: 'skills'; readonly force: boolean }
  | { readonly kind: 'labels' };
