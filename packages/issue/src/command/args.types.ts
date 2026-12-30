export type TriageAgent = 'copilot' | 'claude';

export interface TriageArgs {
  readonly ticket: string;
  readonly agent: TriageAgent;
  readonly json: boolean;
  readonly tickets?: string;
  readonly config?: string;
  readonly model?: string;
  readonly effort?: string;
}

interface ScoreFiles {
  readonly json: boolean;
  readonly set?: string;
  readonly config?: string;
}

export interface NewRunArgs extends ScoreFiles {
  readonly mode: 'run';
  readonly agent: TriageAgent;
  readonly model: string;
  readonly effort?: string;
  readonly only?: readonly string[];
  readonly parallel: number;
}

export interface ContinueArgs extends ScoreFiles {
  readonly mode: 'continue';
  readonly result: string;
  readonly parallel: number;
}

export interface StoredArgs extends ScoreFiles {
  readonly mode: 'rescore' | 'jev';
  readonly result: string;
}

export type ScoreArgs = NewRunArgs | ContinueArgs | StoredArgs;

export interface Words {
  readonly positionals: readonly string[];
  readonly options: Readonly<Record<string, string>>;
  readonly json: boolean;
}

export type IssueArgs =
  | { readonly kind: 'help' }
  | { readonly kind: 'usage'; readonly reason: string }
  | { readonly kind: 'triage'; readonly args: TriageArgs }
  | { readonly kind: 'score'; readonly args: ScoreArgs };
