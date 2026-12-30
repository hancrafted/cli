import type { MemorySeed } from '@hancrafted/host/testing';
import type { AgentAnswer, AgentTask, AgentTraits, CheckLimit, CheckRun, Fs, ProcessRequest } from '@hancrafted/kernel';
import type { LedgerEntry } from '../../standing/ledger.types.ts';
import type { ReplayResult } from '../replay-result.types.ts';

export interface Script {
  readonly script: string;
  readonly commit: string;
  readonly turn: 1 | 2;
  readonly nth: number;
}

export interface ReplayWorld {
  readonly argv?: readonly string[];
  readonly set?: unknown;
  readonly solved?: unknown;
  readonly config?: unknown;
  readonly evidence?: (task: AgentTask) => Readonly<Record<string, unknown>>;
  readonly answer?: (task: AgentTask) => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>;
  readonly run?: (asked: Script) => Partial<CheckRun>;
  readonly problem?: (commit: string, nth: number) => string | undefined;
  readonly failing?: (task: AgentTask) => Partial<AgentAnswer> | undefined;
  readonly leftBehind?: string;
  readonly fileInCommit?: string;
  readonly gitDies?: boolean;
  readonly missing?: readonly string[];
  readonly blind?: (commit: string, nth: number) => boolean;
  readonly traits?: Partial<AgentTraits>;
  readonly files?: Readonly<Record<string, string>>;
  readonly seed?: MemorySeed;
  readonly skill?: string;
  readonly version?: string;
  readonly beforePrepare?: (now: Moment) => Promise<void>;
  readonly beforeCheck?: (commit: string, now: Moment) => Promise<void> | void;
  readonly beforeClose?: (commit: string, nth: number) => void;
  readonly beforeWrite?: (path: string, fs: Fs) => void;
}

export interface Moment {
  readonly file: string;
  readonly text: string;
  readonly result: () => ReplayResult;
  readonly sleep: (milliseconds: number) => Promise<void>;
}

export interface Replayed {
  readonly code: number;
  readonly out: string;
  readonly err: string;
  readonly tasks: readonly AgentTask[];
  readonly ran: readonly ProcessRequest[];
  readonly asked: readonly (Pick<Script, 'script' | 'commit'> & Partial<CheckLimit>)[];
  readonly events: readonly string[];
  readonly commands: readonly (readonly string[])[];
  readonly stored: readonly string[];
  readonly standings: readonly LedgerEntry[];
  readonly textOf: (suffix: string) => string;
}
