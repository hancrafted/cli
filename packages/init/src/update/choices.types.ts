import type { Answers, CiBinary, CleanCodeRuleId, HuskyHook, IntegrationId } from '../plan/plan.types.ts';

export interface Declared {
  readonly adrPacks: string[];
  readonly integrations?: IntegrationId[];
  readonly oxlintRules?: CleanCodeRuleId[];
  readonly huskyHooks?: HuskyHook[];
  readonly ciBinary?: CiBinary;
}

export type Settled = Required<Omit<Declared, 'ciBinary'>> & Pick<Declared, 'ciBinary'>;

export interface Inference {
  readonly settled: Settled;
  readonly lines: readonly string[];
}

export type Choices = { readonly declared: Declared } | { readonly problem: string };

export type { Answers };
