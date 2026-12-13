import type { Pack } from './catalog.types.ts';

export type Selection =
  | { kind: 'selected'; packs: readonly Pack[] }
  | { kind: 'unknown'; ids: readonly string[]; required: readonly string[] };
