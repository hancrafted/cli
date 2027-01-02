export type ForceSpec = { kind: 'off' } | { kind: 'all' } | { kind: 'named'; paths: readonly string[] };

export type UpdateArgs =
  | { kind: 'help' }
  | { kind: 'usage'; message: string }
  | { kind: 'update'; check: boolean; adopt: boolean; force: ForceSpec; keep: readonly string[] };

export type UpdateRun = Extract<UpdateArgs, { kind: 'update' }>;
