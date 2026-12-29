import { antigravitySpec } from '../adapters/antigravity.ts';
import { claudeSpec } from '../adapters/claude.ts';
import { codexSpec } from '../adapters/codex.ts';
import { copilotSpec } from '../adapters/copilot.ts';
import type { CliSpec } from '../cli-agent.ts';
import { isRecord } from '../guards.pure.ts';
import type { AgentSettings } from '../settings.types.ts';

const AGENTS = ['claude', 'copilot', 'antigravity', 'codex', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const SPECS: Record<Exclude<AgentName, 'fake'>, CliSpec> = {
  claude: claudeSpec,
  copilot: copilotSpec,
  antigravity: antigravitySpec,
  codex: codexSpec,
};

type Limits = Pick<CliSpec, 'efforts' | 'contextWindows'>;

const NO_LIMITS: Limits = { efforts: [], contextWindows: [] };

const limitsOf = (agent: AgentName): Limits => (agent === 'fake' ? NO_LIMITS : SPECS[agent]);

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly contextWindow?: number;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const isOneOf = (accepted: readonly unknown[], value: unknown): boolean =>
  value === undefined || accepted.includes(value);

const isSkillName = (value: unknown): value is string => typeof value === 'string' && /^[\w-]+$/.test(value);

interface RawProviderConfig {
  readonly agent: AgentName;
  readonly skill?: unknown;
  readonly model?: unknown;
  readonly effort?: unknown;
  readonly contextWindow?: unknown;
}

const isValidConfig = (value: unknown): value is RawProviderConfig =>
  isRecord(value) &&
  isAgentName(value.agent) &&
  (value.skill === undefined || isSkillName(value.skill)) &&
  isOneOf(limitsOf(value.agent).efforts, value.effort) &&
  isOneOf(limitsOf(value.agent).contextWindows, value.contextWindow);

const accepted = (limit: keyof Limits): string =>
  Object.entries(SPECS)
    .map(([agent, spec]) => `${agent}: ${spec[limit].join(', ') || 'none'}`)
    .join('; ');

const refusal = (): string =>
  [
    'provider config needs agent (claude, copilot, antigravity, codex or fake), optionally skill (a folder name under skills/)',
    `an effort the agent's CLI accepts (${accepted('efforts')})`,
    `and a contextWindow in tokens it can be set to (${accepted('contextWindows')})`,
  ].join(', ');

export function parseProviderConfig(value: unknown): ProviderConfig {
  if (!isValidConfig(value)) throw new Error(refusal());
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
    ...(typeof value.contextWindow === 'number' ? { contextWindow: value.contextWindow } : {}),
  };
}

export const binaryFor = (agent: AgentName, settings: AgentSettings): string | undefined =>
  agent === 'fake' ? undefined : SPECS[agent].binary(settings);
