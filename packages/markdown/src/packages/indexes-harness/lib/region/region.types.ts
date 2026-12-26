export type RegionWrite =
  | { readonly kind: 'replaced'; readonly text: string }
  | { readonly kind: 'refused'; readonly cause: string };
