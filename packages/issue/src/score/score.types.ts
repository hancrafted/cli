import type { AgentUsage } from '@hancrafted/kernel';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';

export interface Expectation {
  readonly must: readonly string[];
  readonly may: readonly string[];
}

export type Labels = Readonly<Record<string, readonly string[]>>;

export interface ScoreCase {
  readonly id: string;
  readonly ticket: Ticket;
  readonly expected: Readonly<Record<string, Expectation>>;
  readonly source: { readonly url: string; readonly commits: readonly string[] };
}

export interface ScoreSet {
  readonly codeAt: string;
  readonly bars: Readonly<Record<string, number>>;
  readonly keywords: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
  readonly cases: readonly ScoreCase[];
}

export interface Correction {
  readonly case: string;
  readonly field: string;
  readonly expected: Expectation;
  readonly reason: string;
  readonly by: string;
}

export type ParsedSet =
  | { readonly kind: 'parsed'; readonly set: ScoreSet; readonly corrections: readonly Correction[] }
  | { readonly kind: 'refused'; readonly problems: readonly string[] };

interface Measured {
  readonly milliseconds?: number;
  readonly usage?: AgentUsage;
}

export interface AgentRun extends Measured {
  readonly proposal?: Proposal;
  readonly problems?: readonly string[];
}

export interface JevRun extends Measured {
  readonly labels?: Labels;
  readonly problems?: readonly string[];
}

export interface CaseRun {
  readonly agent: AgentRun;
  readonly jev?: JevRun;
}

export interface ScoreResult {
  readonly at: string;
  readonly set: string;
  readonly config: string;
  readonly skill: string;
  readonly agent: string;
  readonly model: string | null;
  readonly effort: string | null;
  readonly codeAt: string;
  readonly jev: boolean;
  readonly selected: readonly string[];
  readonly complete: boolean;
  readonly results: Readonly<Record<string, CaseRun>>;
}

export interface Tally {
  readonly field: string;
  readonly scorer: 'agent' | 'keyword rule' | 'Jev';
  readonly before: number;
  readonly after: number;
  readonly outOf: number;
  readonly bar: number;
  readonly met: boolean;
}
