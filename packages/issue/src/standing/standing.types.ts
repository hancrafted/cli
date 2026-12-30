import type { BarConfig, PartStep, ScoreName, TriageConfig } from '../config/config.types.ts';
import type { OwnMove, Settled } from '../evidence/move.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { PartVerdict, Verdict, Version } from '../record/verdict.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';

export interface ScoreOfVersion {
  readonly score: ScoreName;
  readonly version: Version;
  readonly setHash: string;
  readonly at: string;
  readonly met: boolean;
  readonly progress: string;
}

export interface MeasuredRead {
  readonly measured: readonly ScoreOfVersion[];
  readonly setHashes: Readonly<Partial<Record<ScoreName, string>>>;
  readonly problems: readonly string[];
}

export interface Facts extends MeasuredRead {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly version: Version;
  readonly verdicts: readonly PartVerdict[];
  readonly settled: readonly Settled[];
  readonly unread?: string;
}

export interface Counted {
  readonly ticket: string;
  readonly position: number;
  readonly verdict: Verdict | 'unread';
  readonly fields: Readonly<Record<string, Verdict>>;
}

export interface Overruled {
  readonly field?: string;
  readonly overruled: number;
  readonly of: number;
  readonly allowed: number;
}

export interface Standing {
  readonly part: string;
  readonly configured: PartStep;
  readonly now: PartStep;
  readonly why: readonly string[];
  readonly since?: string;
  readonly bar: BarConfig | null;
  readonly score: string | null;
  readonly confirmed: number | 'unknown' | null;
  readonly overruled: readonly Overruled[];
}

export type Standings = Readonly<Record<string, Standing>>;

export interface Skills {
  readonly triage: string;
  readonly sent: string;
}

export interface PartsAsked extends MeasuredRead {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly version: Version;
  readonly reader?: TicketReader;
  readonly alsoSettle?: readonly OwnMove[];
  readonly everyPart?: boolean;
}

export interface Judged {
  readonly standings: Standings;
  readonly settled: readonly Settled[];
}
