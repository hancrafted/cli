import type { Outcome } from '@hancrafted/kernel';

export interface Answer {
  code: Outcome;
  out: string;
  err: string;
  ran: string[];
}

export interface Faking {
  readonly npmSaves?: boolean;
  readonly globalConfig?: string;
  readonly folder?: string;
  readonly home?: string;
}
