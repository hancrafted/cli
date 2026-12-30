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

export interface Words {
  readonly positionals: readonly string[];
  readonly options: Readonly<Record<string, string>>;
  readonly json: boolean;
}

export type IssueArgs =
  | { readonly kind: 'help' }
  | { readonly kind: 'usage'; readonly reason: string }
  | { readonly kind: 'triage'; readonly args: TriageArgs };
