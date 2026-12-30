import type { MemorySeed } from '@hancrafted/host/testing';
import type { AgentAnswer, AgentTask, AgentTraits, CheckRun } from '@hancrafted/kernel';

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
  readonly missing?: readonly string[];
  readonly blind?: (commit: string, nth: number) => boolean;
  readonly traits?: Partial<AgentTraits>;
  readonly files?: Readonly<Record<string, string>>;
  readonly seed?: MemorySeed;
  readonly skill?: string;
  readonly version?: string;
  readonly beforeCheck?: (commit: string) => Promise<void>;
}

export interface Replayed {
  readonly code: number;
  readonly out: string;
  readonly err: string;
  readonly tasks: readonly AgentTask[];
  readonly asked: readonly Pick<Script, 'script' | 'commit'>[];
  readonly events: readonly string[];
  readonly commands: readonly (readonly string[])[];
  readonly stored: readonly string[];
  readonly textOf: (suffix: string) => string;
}
