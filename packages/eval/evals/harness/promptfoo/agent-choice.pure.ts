import { isRecord } from '../guards.pure.ts';

export const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

export interface ProviderConfig {
  readonly agent: AgentName;
  /** The skill installed from the ref, `skills/<skill>` in the repo; absent means the eval folder's own name. */
  readonly skill?: string;
  readonly model?: string;
}

const isAgentName = (value: unknown): value is AgentName => AGENTS.some((name) => name === value);

const isSkillName = (value: unknown): value is string => typeof value === 'string' && /^[\w-]+$/.test(value);

/** The `config:` of a provider entry in promptfooconfig.yaml. */
export function parseProviderConfig(value: unknown): ProviderConfig {
  if (isRecord(value) && isAgentName(value.agent) && (value.skill === undefined || isSkillName(value.skill))) {
    return {
      agent: value.agent,
      ...(typeof value.skill === 'string' ? { skill: value.skill } : {}),
      ...(typeof value.model === 'string' ? { model: value.model } : {}),
    };
  }
  throw new Error(
    'provider config needs agent (claude, copilot or fake) and, optionally, skill (a folder name under skills/)',
  );
}

/**
 * Real CLIs spend subscription runs, so they need EVALS_LIVE=1 unless EVALS_<AGENT>_BIN names a stand-in.
 * Returns the stand-in binary, if any.
 */
export function binaryFor(agent: AgentName, environment: NodeJS.ProcessEnv): string | undefined {
  if (agent === 'fake') return undefined;
  const binary = environment[`EVALS_${agent.toUpperCase()}_BIN`];
  if (binary === undefined && environment.EVALS_LIVE !== '1') {
    throw new Error(`a run against the real ${agent} CLI spends subscription runs; set EVALS_LIVE=1 to opt in`);
  }
  return binary;
}
