export type TargetRead =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'absent' }
  | { readonly kind: 'refused'; readonly cause: string };

export type TargetStep =
  | { readonly kind: 'found' }
  | { readonly kind: 'absent' }
  | { readonly kind: 'refused'; readonly cause: string };

export interface TargetChange {
  readonly path: string;
  readonly before: string | undefined;
  readonly after: string;
}
