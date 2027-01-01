import type { Assets, InterruptSignal, Outcome, ProcessRequest } from '@hancrafted/kernel';

export interface Sinks {
  writes: string[];
  foreign: ProcessRequest[];
  order: string[];
}

export interface Answer extends Sinks {
  code: Outcome;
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
