import { claudeSpec } from '../adapters/claude.ts';
import { copilotSpec } from '../adapters/copilot.ts';
import { fakeSpec } from '../adapters/fake.ts';
import type { CliSpec } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';

export const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const SPECS: Record<AgentName, CliSpec> = { claude: claudeSpec, copilot: copilotSpec, fake: fakeSpec };

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: string;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const effortFits = (agent: AgentName, effort: unknown): boolean =>
  effort === undefined || SPECS[agent].efforts.some((level) => level === effort);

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
      `provider config needs agent (claude, copilot or fake), optionally skill (a folder name under skills/), and an effort the agent's CLI accepts (copilot: ${SPECS.copilot.efforts.join(', ')}; claude: ${SPECS.claude.efforts.join(', ')})`,
    );
  }
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
  };
}

export const binaryFor = (agent: AgentName, environment: NodeJS.ProcessEnv): string | undefined =>
  SPECS[agent].binary(environment);
