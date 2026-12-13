export type AdrArgs =
  | { kind: 'check'; base: string | undefined }
  | { kind: 'sync'; check: boolean; packs: readonly string[] }
  | { kind: 'packs-list' }
  | { kind: 'help' }
  | { kind: 'usage' };
