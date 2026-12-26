import type { Assets, ExitCode, InterruptSignal, ProcessRequest } from '@hancrafted/kernel';

export interface Sinks {
  writes: string[];
  foreign: ProcessRequest[];
  order: string[];
}

export interface Outcome extends Sinks {
  code: ExitCode;
  out: string;
  err: string;
}

export interface Behaviour {
  failing?: string;
  npmrc?: { saveExact?: boolean };
  assets?: Assets;
  version?: string;
  variables?: Readonly<Record<string, string | undefined>>;
  onWrite?: (path: string, fire: (signal: InterruptSignal) => void) => void;
  failWrite?: (path: string) => boolean;
  failRemove?: (path: string) => boolean;
  firstOnPath?: string;
}
