import type {
  AgentAnswer,
  AgentHarness,
  AgentTask,
  AgentTraits,
  AgentUsage,
  CheckRun,
  CheckWorkshop,
  Ports,
  ProcessRequest,
  ProcessResult,
} from '@hancrafted/kernel';
import type { standInGithub } from './stand-in-github.impure.ts';
import type { configDocument } from './triage-fixtures.pure.ts';

export type Github = ReturnType<typeof standInGithub>;

type ConfigDocument = ReturnType<typeof configDocument>;

interface MemorySeed {
  files: Readonly<Record<string, string>>;
  assets: Readonly<Record<string, string>>;
  variables: Readonly<Record<string, string>>;
  startedAt: number;
  respond(request: ProcessRequest): Promise<ProcessResult>;
}

export interface Memory {
  readonly memoryPorts: (seed: MemorySeed) => Ports;
  readonly memoryCheckWorkshop: (seed: {
    run(script: string, turn: 1 | 2): Partial<CheckRun>;
    problem(): string | undefined;
  }) => CheckWorkshop & {
    scripts(): readonly string[];
    openPreparations(): number;
    preparations(): readonly unknown[];
  };
  readonly memoryAgentHarness: (seed: {
    traits: Pick<AgentTraits, 'efforts'>;
    run(task: AgentTask): Promise<Partial<AgentAnswer>>;
  }) => AgentHarness & {
    tasks(): readonly AgentTask[];
  };
}

export interface EvidenceWorld {
  readonly run?: (script: string, turn: 1 | 2) => Partial<CheckRun> | undefined;
  readonly problem?: string;
  readonly files?: Readonly<Record<string, string>>;
}

export type Spend = (milliseconds: number) => Promise<void>;

export interface WorldChanges {
  readonly model?: false;
  readonly measured?: false | { readonly model?: string; readonly effort?: string };
  readonly ledger?: false;
  readonly labelsSince?: string;
  readonly moving?: { readonly step?: 1 | 2; readonly since?: string };
  readonly evidence?: EvidenceWorld;
  readonly writes?: Partial<ConfigDocument['writes']>;
  readonly labelsStep?: 1 | 2;
  readonly concernStep?: 1 | 2;
  readonly tweak?: (document: ConfigDocument) => unknown;
  readonly answer?: unknown;
  readonly during?: (github: Github, spend: Spend) => unknown;
  readonly usage?: AgentUsage;
  readonly ending?: Partial<AgentAnswer>;
  readonly variables?: Readonly<Record<string, string>>;
  readonly refusedConnections?: readonly string[];
  readonly fs?: (fs: Ports['fs']) => Partial<Ports['fs']>;
}
