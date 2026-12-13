import { isRecord } from '../guards.pure.ts';

export const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Effort = (typeof EFFORTS)[number];

const EFFORTS_BY_AGENT: Record<AgentName, readonly Effort[]> = {
  copilot: EFFORTS,
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  fake: [],
};

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: Effort;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const isEffort = (value: unknown): value is Effort => EFFORTS.some((level) => level === value);

const effortFits = (agent: AgentName, effort: unknown): boolean =>
  effort === undefined || EFFORTS_BY_AGENT[agent].some((level) => level === effort);

const isSkillName = (value: unknown): value is string => typeof value === 'string' && /^[\w-]+$/.test(value);

interface RawProviderConfig {
  readonly agent: AgentName;
  readonly skill?: unknown;
  readonly model?: unknown;
  readonly effort?: unknown;
}

const isValidConfig = (value: unknown): value is RawProviderConfig =>
  isRecord(value) &&
  isAgentName(value.agent) &&
  (value.skill === undefined || isSkillName(value.skill)) &&
  effortFits(value.agent, value.effort);

export function parseProviderConfig(value: unknown): ProviderConfig {
  if (!isValidConfig(value)) {
    throw new Error(
      `provider config needs agent (claude, copilot or fake), optionally skill (a folder name under skills/), and an effort the agent's CLI accepts (copilot: ${EFFORTS_BY_AGENT.copilot.join(', ')}; claude: ${EFFORTS_BY_AGENT.claude.join(', ')})`,
    );
  }
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(isEffort(value.effort) ? { effort: value.effort } : {}),
  };
}

export function binaryFor(agent: AgentName, environment: NodeJS.ProcessEnv): string | undefined {
  if (agent === 'fake') return undefined;
  const binary = environment[`EVALS_${agent.toUpperCase()}_BIN`];
  if (binary === undefined && environment.EVALS_LIVE !== '1') {
    throw new Error(`a run against the real ${agent} CLI spends subscription runs; set EVALS_LIVE=1 to opt in`);
  }
  return binary;
}
