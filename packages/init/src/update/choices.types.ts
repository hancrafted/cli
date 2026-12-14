import type { Answers, CleanCodeRuleId, HuskyHook, IntegrationId } from '../plan/plan.types.ts';

export interface Declared {
  readonly adrPacks: string[];
  readonly integrations?: IntegrationId[];
  readonly oxlintRules?: CleanCodeRuleId[];
  readonly huskyHooks?: HuskyHook[];
}

export type Settled = Required<Declared>;

export interface Inference {
  readonly settled: Settled;
  readonly lines: readonly string[];
}

export type Choices = { readonly declared: Declared } | { readonly problem: string };

export type { Answers };
