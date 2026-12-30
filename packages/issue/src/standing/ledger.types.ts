import type { Unreadable } from '../record/decision.types.ts';
import type { Version } from '../record/verdict.types.ts';

export interface Proof {
  readonly from: string;
  readonly score?: { readonly at: string; readonly progress: string };
  readonly tickets?: readonly string[];
}

export interface Earned {
  readonly kind: 'earned';
  readonly part: string;
  readonly at: string;
  readonly version: Version;
  readonly bar: string;
  readonly setHash?: string;
  readonly proof: Proof;
}

export interface Fallen {
  readonly kind: 'fallen';
  readonly part: string;
  readonly at: string;
  readonly version: Version;
  readonly why: string;
}

export type LedgerEntry = Earned | Fallen;

export interface LedgerRead {
  readonly entries: readonly LedgerEntry[];
  readonly unreadable: readonly Unreadable[];
}

export interface Ledger {
  read(): LedgerRead;
  write(entry: LedgerEntry): void;
}
