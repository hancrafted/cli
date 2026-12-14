import { claudeSpec } from '../adapters/claude.ts';
import { copilotSpec } from '../adapters/copilot.ts';
import { isRecord } from '../guards.pure.ts';
import type { AgentSettings } from '../settings.types.ts';

const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const EFFORTS: Record<AgentName, readonly string[]> = {
  claude: claudeSpec.efforts,
  copilot: copilotSpec.efforts,
  fake: [],
};

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: string;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const effortFits = (agent: AgentName, effort: unknown): boolean =>
  effort === undefined || EFFORTS[agent].some((level) => level === effort);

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
      `provider config needs agent (claude, copilot or fake), optionally skill (a folder name under skills/), and an effort the agent's CLI accepts (copilot: ${EFFORTS.copilot.join(', ')}; claude: ${EFFORTS.claude.join(', ')})`,
    );
  }
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
  };
}

const SPECS = { claude: claudeSpec, copilot: copilotSpec } as const;

export const binaryFor = (agent: AgentName, settings: AgentSettings): string | undefined =>
  agent === 'fake' ? undefined : SPECS[agent].binary(settings);
