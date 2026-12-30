import type { BarConfig, PartStep, ScoreName, TriageConfig } from '../config/config.types.ts';
import type { OwnMove, Settled } from '../evidence/move.types.ts';
import type { Records, Unreadable } from '../record/decision.types.ts';
import type { PartVerdict, Verdict, Version } from '../record/verdict.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import type { Fallen, Ledger, LedgerEntry } from './ledger.types.ts';

export interface ScoreOfVersion {
  readonly score: ScoreName;
  readonly version: Version;
  readonly setHash: string;
  readonly at: string;
  readonly met: boolean;
  readonly progress: string;
  readonly notAsToday?: string;
}

export interface MeasuredRead {
  readonly measured: readonly ScoreOfVersion[];
  readonly setHashes: Readonly<Partial<Record<ScoreName, string>>>;
  readonly problems: Readonly<Partial<Record<ScoreName, readonly string[]>>>;
}

export interface Counting {
  readonly tickets: readonly string[];
  readonly from: number;
}

export interface Row {
  readonly tickets: readonly string[];
  readonly from?: string;
  readonly unread?: string;
  readonly isCutOff?: true;
}

export interface PartSeen {
  readonly verdicts: readonly PartVerdict[];
  readonly settled: readonly Settled[];
  readonly unread?: string;
  readonly row?: Row;
  readonly unwritten?: string;
}

export interface PartFacts extends MeasuredRead {
  readonly config: TriageConfig;
  readonly version: Version;
  readonly bars: Readonly<Record<string, string>>;
  readonly unreadable: readonly Unreadable[];
  readonly entries: readonly LedgerEntry[];
  readonly brokenEntries: readonly Unreadable[];
  readonly seen: Readonly<Record<string, PartSeen>>;
  readonly leftOver?: number;
  readonly stoppedBy?: number;
  readonly beforeScore?: ScoreName;
}

export interface Counted {
  readonly ticket: string;
  readonly position: number;
  readonly overruledBy: number;
  readonly verdict: Verdict;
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
  readonly earned: string | null;
  readonly fallen: Pick<Fallen, 'at' | 'why'> | null;
  readonly score: string | null;
  readonly confirmed: number | 'unknown' | null;
  readonly confirmedNote?: string;
  readonly countedFrom?: string;
  readonly overruled: readonly Overruled[];
  readonly unwritten?: string;
}

export type Standings = Readonly<Record<string, Standing>>;

export interface Skills {
  readonly triage: string;
  readonly sent: string;
  readonly message: string;
}

export interface OnThisMachine extends MeasuredRead {
  readonly bars: Readonly<Record<string, string>>;
  readonly ledger: Ledger;
  readonly now: () => string;
}

export interface PartsAsked extends OnThisMachine {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly version: Version;
  readonly reader?: TicketReader;
  readonly alsoSettle?: readonly OwnMove[];
  readonly withProgress?: boolean;
  readonly beforeScore?: ScoreName;
}

export interface JudgedParts {
  readonly standings: Standings;
  readonly settled: readonly Settled[];
  readonly written: readonly LedgerEntry[];
  readonly unsure: readonly string[];
  readonly brokenEntries: readonly Unreadable[];
}
