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

export interface ScoreArgs {
  readonly agent: TriageAgent;
  readonly json: boolean;
  readonly jev: boolean;
  readonly parallel: number;
  readonly set?: string;
  readonly config?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly only?: readonly string[];
  readonly rescore?: string;
}

export interface Words {
  readonly positionals: readonly string[];
  readonly options: Readonly<Record<string, string>>;
  readonly json: boolean;
  readonly jev: boolean;
}

export type IssueArgs =
  | { readonly kind: 'help' }
  | { readonly kind: 'usage'; readonly reason: string }
  | { readonly kind: 'triage'; readonly args: TriageArgs }
  | { readonly kind: 'score'; readonly args: ScoreArgs };
