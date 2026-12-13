export type InitArgs =
  | { kind: 'init'; yes: boolean; dryRun: boolean }
  | { kind: 'render'; rest: readonly string[] }
  | { kind: 'help' }
  | { kind: 'usage' };
