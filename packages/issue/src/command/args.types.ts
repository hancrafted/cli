import type { ChecksArgs } from '../replay/replay-args.types.ts';

export type TriageAgent = 'copilot' | 'claude';

export interface AgentArgs {
  readonly agent: TriageAgent;
  readonly json: boolean;
  readonly write: boolean;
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

export interface TriageArgs extends AgentArgs {
  readonly ticket: string;
  readonly tickets?: string;
}

export interface AllArgs extends AgentArgs {
  readonly again: boolean;
  readonly limit?: number;
}

export interface ListArgs extends AgentArgs {
  readonly tickets: string;
  readonly parallel: number;
  readonly csv: boolean;
}

export interface SummaryArgs {
  readonly agent?: TriageAgent;
  readonly model?: string;
  readonly effort?: string;
  readonly json: boolean;
  readonly offline: boolean;
  readonly since?: string;
  readonly config?: string;
}

export interface CompareArgs {
  readonly first: string;
  readonly second: string;
  readonly json: boolean;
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
  | { readonly kind: 'score'; readonly args: ScoreArgs }
  | { readonly kind: 'checks'; readonly args: ChecksArgs }
  | { readonly kind: 'all'; readonly args: AllArgs }
  | { readonly kind: 'list'; readonly args: ListArgs }
  | { readonly kind: 'compare'; readonly args: CompareArgs }
  | { readonly kind: 'summary'; readonly args: SummaryArgs };
