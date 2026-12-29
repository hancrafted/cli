import type { AgentAnswer, AgentHarness, AgentQuestion, AgentReply, AgentTask, AgentTraits } from '@hancrafted/kernel';

export interface MemoryAgentSeed {
  readonly run?: (task: AgentTask) => Partial<AgentAnswer> | Promise<Partial<AgentAnswer>>;
  readonly ask?: (question: AgentQuestion) => Partial<AgentReply>;
  readonly traits?: Partial<AgentTraits>;
}

export interface MemoryAgentHarness extends AgentHarness {
  tasks(): readonly AgentTask[];
}
