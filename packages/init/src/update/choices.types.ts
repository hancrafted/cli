import type { Answers, CiBinary, CleanCodeRuleId, GitHookPlans, IntegrationId } from '../plan/plan.types.ts';

export interface Settled {
  readonly packs: readonly string[];
  readonly integrations: readonly IntegrationId[];
  readonly lintRules: readonly CleanCodeRuleId[];
  readonly gitHooks: GitHookPlans;
  readonly ciBinary: CiBinary | undefined;
  readonly suiteFolders: readonly string[] | undefined;
}

export interface Inference {
  readonly settled: Settled;
  readonly lines: readonly string[];
}

export type { Answers };
