import type {
  AbsolutePath,
  AgentAnswer,
  AgentHarness,
  AgentTask,
  Assets,
  CheckWorkshop,
  IsolatedAgentName,
  Ports,
} from '@hancrafted/kernel';
import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Judged } from '../triage/outcome.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Evidence } from './evidence.types.ts';

export interface Investigation {
  readonly agentHarness: AgentHarness;
  readonly checkWorkshop: CheckWorkshop;
  readonly proc: Ports['proc'];
  readonly machine: Ports['machine'];
  readonly clock: Ports['clock'];
  readonly assets: Assets;
  readonly config: TriageConfig;
  readonly cwd: AbsolutePath;
  readonly commit?: string;
  readonly agent: IsolatedAgentName;
  readonly model?: string;
  readonly effort?: string;
  spentMilliseconds(): number;
}

export type Asking = Pick<
  Investigation,
  'agentHarness' | 'assets' | 'config' | 'agent' | 'model' | 'effort' | 'spentMilliseconds'
> &
  Pick<AgentTask, 'ended'>;

export type Judging = Pick<Investigation, 'proc' | 'machine' | 'config' | 'cwd'>;

export type EndedAnswer = Pick<
  AgentAnswer,
  'output' | 'exitCode' | 'stderr' | 'timedOut' | 'modelAnswered' | 'failure'
>;

export interface Answered {
  readonly answer: EndedAnswer;
  readonly ticket: Ticket;
  readonly commit: string;
}

export type Offered =
  | { readonly kind: 'offered'; readonly proposal: Proposal; readonly evidence: Evidence }
  | Extract<Judged, { readonly kind: 'failed' }>;
