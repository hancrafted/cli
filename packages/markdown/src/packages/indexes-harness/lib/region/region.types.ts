import type { IndexRefusalCode } from '../../../response-contract/index.ts';

export type RegionWrite =
  | { readonly kind: 'replaced'; readonly text: string }
  | { readonly kind: 'refused'; readonly refusal: IndexRefusalCode };
