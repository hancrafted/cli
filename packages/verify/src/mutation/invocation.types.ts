export type MutationMode = 'advisory' | 'gate';

export interface MutationFacts {
  mergeBase: string | null;
  hasRunnerConfig: boolean;
}

export interface Invocation {
  args: string[];
  notes: string[];
}

export interface Outcome {
  code: number;
  line: string;
}
