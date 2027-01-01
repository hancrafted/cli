import type { Outcome } from '@hancrafted/kernel';

export type MutationMode = 'advisory' | 'gate';

export interface MutationFacts {
  mergeBase: string | null;
  hasRunnerConfig: boolean;
}

export interface Invocation {
  args: string[];
  notes: string[];
}

export interface MutationVerdict {
  outcome: Outcome;
  line: string;
}
