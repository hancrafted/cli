export type QueryResult<TRequirements = unknown> = GovernedPath<TRequirements> | InvisiblePath;

export type IntentRequirements = Readonly<Record<string, unknown>>;

// spec: packages/markdown/docs/decision-records/0011-claim-is-what-a-module-asks-of-a-path.md#claim-is-what-one-candidate-rule-asks-of-one-path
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
