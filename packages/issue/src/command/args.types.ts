export type TriageAgent = 'copilot' | 'claude';

export interface AgentArgs {
  readonly agent: TriageAgent;
  readonly json: boolean;
  readonly write: boolean;
  readonly config?: string;
  readonly model?: string;
  readonly effort?: string;
}

export interface TriageArgs extends AgentArgs {
  readonly ticket: string;
  readonly tickets?: string;
}

export interface AllArgs extends AgentArgs {
  readonly again: boolean;
  readonly limit?: number;
}

export interface SummaryArgs {
  readonly json: boolean;
  readonly offline: boolean;
  readonly since?: string;
  readonly config?: string;
}

export interface Words {
  readonly positionals: readonly string[];
  readonly options: Readonly<Record<string, string>>;
  readonly switches: readonly string[];
}

export type IssueArgs =
  | { readonly kind: 'help' }
  | { readonly kind: 'usage'; readonly reason: string }
  | { readonly kind: 'triage'; readonly args: TriageArgs }
  | { readonly kind: 'all'; readonly args: AllArgs }
  | { readonly kind: 'summary'; readonly args: SummaryArgs };
