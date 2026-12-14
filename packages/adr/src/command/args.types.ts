export type CheckOutput = 'console' | 'json';

export type AdrArgs =
  | { kind: 'check'; base: string | undefined; output: CheckOutput }
  | { kind: 'sync'; check: boolean; packs: readonly string[] }
  | { kind: 'packs-list' }
  | { kind: 'help' }
  | { kind: 'usage' };
