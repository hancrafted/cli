import type { AgentAnswer, AgentTask } from '@hancrafted/kernel';

export interface SentTicket {
  readonly title: string;
  readonly body: string;
  readonly labels?: readonly string[];
}

export interface ProjectWorld {
  readonly argv?: readonly string[];
  readonly config?: unknown;
  readonly tickets?: unknown;
  readonly answer?: (task: AgentTask) => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>;
  readonly evidenceSkill?: string;
  readonly files?: Readonly<Record<string, string>>;
  readonly links?: Readonly<Record<string, string>>;
  readonly top?: string;
  readonly commit?: string;
  readonly tracked?: readonly string[];
  readonly variables?: Readonly<Record<string, string>>;
}
