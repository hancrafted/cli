import type { ExitCode } from '@hancrafted/kernel';

export interface Outcome {
  code: ExitCode;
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
