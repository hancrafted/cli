export type QueryResult<TRequirements = unknown> = GovernedPath<TRequirements> | InvisiblePath;

export type IntentRequirements = Readonly<Record<string, unknown>>;

export interface GovernedPath<TRequirements = unknown> {
  governance: 'governed';
  path: string;
  modules: readonly ModuleRequirements<TRequirements>[];
}

export interface ModuleClaim<TRequirements = unknown> {
  rule: { ruleId: string; intent: string };
  requirements: TRequirements;
}

export interface ModuleRequirements<TRequirements = unknown> extends ModuleClaim<TRequirements> {
  module: string;
}

export interface InvisiblePath {
  governance: 'invisible';
  path: string;
}
