import type { AgentName, AgentHarness } from '@hancrafted/kernel';

import { isRecord } from '../guards.pure.ts';
import { InvalidCall } from '../invalid-call.pure.ts';

const AGENTS: readonly AgentName[] = ['claude', 'copilot', 'antigravity', 'codex', 'fake'];

export interface ProviderConfig {
  readonly agent: AgentName;
  readonly skill?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly contextWindow?: number;
}

type TraitsOf = AgentHarness['traits'];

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

const isValidConfig = (value: unknown, traitsOf: TraitsOf): value is RawProviderConfig =>
  isRecord(value) &&
  isAgentName(value.agent) &&
  (value.skill === undefined || isSkillName(value.skill)) &&
  isOneOf(traitsOf(value.agent).efforts, value.effort) &&
  isOneOf(traitsOf(value.agent).contextWindows, value.contextWindow);

const accepted = (limit: 'efforts' | 'contextWindows', traitsOf: TraitsOf): string =>
  AGENTS.filter((agent) => agent !== 'fake')
    .map((agent) => `${agent}: ${traitsOf(agent)[limit].join(', ') || 'none'}`)
    .join('; ');

const refusal = (traitsOf: TraitsOf): string =>
  [
    'provider config needs agent (claude, copilot, antigravity, codex or fake), optionally skill (a folder name under skills/)',
    `an effort the agent's CLI accepts (${accepted('efforts', traitsOf)})`,
    `and a contextWindow in tokens it can be set to (${accepted('contextWindows', traitsOf)})`,
  ].join(', ');

export function parseProviderConfig(value: unknown, traitsOf: TraitsOf): ProviderConfig {
  if (!isValidConfig(value, traitsOf)) throw new InvalidCall(refusal(traitsOf));
  return {
    agent: value.agent,
    ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
    ...(typeof value.model === 'string' ? { model: value.model } : {}),
    ...(typeof value.effort === 'string' ? { effort: value.effort } : {}),
    ...(typeof value.contextWindow === 'number' ? { contextWindow: value.contextWindow } : {}),
  };
}
