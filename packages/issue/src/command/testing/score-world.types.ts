import type { MemorySeed } from '@hancrafted/host/testing';
import type { AgentAnswer, AgentTask, AgentTraits, ProcessRequest } from '@hancrafted/kernel';

export type Picks = Readonly<Record<string, readonly [string, readonly string[]]>>;

export interface World {
  readonly argv?: readonly string[];
  readonly set?: unknown;
  readonly corrections?: unknown;
  readonly config?: unknown;
  readonly skill?: string;
  readonly version?: string;
  readonly picks?: Picks;
  readonly answer?: (task: AgentTask) => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>;
  readonly traits?: Partial<AgentTraits>;
  readonly tree?: Readonly<Record<string, string>>;
  readonly top?: string;
  readonly seed?: MemorySeed;
  readonly live?: boolean;
  readonly apiKey?: string;
  readonly keychain?: Readonly<Record<string, string>>;
  readonly keychainAsked?: (service: string) => void;
  readonly fetch?: typeof fetch;
  readonly files?: Readonly<Record<string, string>>;
  readonly beforeWrite?: (path: string) => void;
  readonly locked?: (path: string) => void;
}

export interface AskedJev {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: { model: string; state: string; questions: Record<string, SentQuestion> };
}

export interface SentQuestion {
  readonly type: 'choice' | 'noul';
  readonly instructions: string;
  readonly criteria?: Record<string, string>;
}

export interface ScoredWorld {
  readonly code: number;
  readonly out: string;
  readonly err: string;
  readonly tasks: readonly AgentTask[];
  readonly stored: readonly string[];
  readonly textOf: (suffix: string) => string;
  readonly ran: readonly ProcessRequest[];
  readonly written: readonly string[];
}
