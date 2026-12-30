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
  readonly ticket: Omit<Ticket, 'ownComments'>;
  readonly expected: Readonly<Record<string, Expectation>>;
  readonly source?: { readonly url: string; readonly commits: readonly string[] };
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

export interface Measured {
  readonly milliseconds?: number;
  readonly usage?: AgentUsage;
  readonly models?: readonly string[];
}

export type Ran = Measured & { readonly kind: string };

export type Results<Run extends Ran = AgentRun> = Readonly<Record<string, CaseRun<Run>>>;

export type AgentRun = Measured &
  (
    | { readonly kind: 'proposed'; readonly proposal: Proposal }
    | { readonly kind: 'refused' | 'run-failed'; readonly problems: readonly string[] }
  );

export interface JevRun extends Measured {
  readonly kind: 'answered' | 'refused' | 'run-failed';
  readonly labels?: Labels;
  readonly problems?: readonly string[];
}

export interface CaseRun<Run extends Ran = AgentRun> {
  readonly agent: Run;
  readonly earlier?: readonly Run[];
}

export interface JevAnswers {
  readonly at: string;
  readonly model: string;
  readonly config: string;
  readonly answers: Readonly<Record<string, JevRun>>;
}

export interface Hashes {
  readonly set: string;
  readonly reading?: string;
  readonly config: string;
  readonly skill: string;
  readonly message: string;
}

export interface Today {
  readonly hashes: Hashes;
  readonly hancrafted: string;
  readonly standIn: boolean;
}

export interface Column {
  readonly field: string;
  readonly values: readonly string[];
}

export interface LeftOut {
  readonly id: string;
  readonly reason: string;
}

export interface ScoreResult {
  readonly at: string;
  readonly hancrafted: string;
  readonly hashes: Hashes;
  readonly agent: 'copilot' | 'claude';
  readonly standIn: boolean;
  readonly model: string;
  readonly effort: string | null;
  readonly codeAt: string;
  readonly source?: string;
  readonly rules?: Readonly<Record<string, readonly string[]>>;
  readonly columns?: readonly Column[];
  readonly ticketHashes?: Readonly<Record<string, string>>;
  readonly leftOut?: readonly LeftOut[];
  readonly selected: readonly string[];
  readonly notSelected?: readonly string[];
  readonly complete: boolean;
  readonly results: Results;
  readonly jev?: JevAnswers;
}

export interface Tally {
  readonly field: string;
  readonly scorer: 'agent' | 'keyword rule' | 'always the commonest' | 'Jev';
  readonly before: number;
  readonly after: number;
  readonly outOf: number;
  readonly bar: number;
  readonly met: boolean;
}
