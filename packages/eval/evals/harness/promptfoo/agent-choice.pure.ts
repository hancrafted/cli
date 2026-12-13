import { isRecord } from '../guards.pure.ts';

export const AGENTS = ['claude', 'copilot', 'fake'] as const;
export type AgentName = (typeof AGENTS)[number];

const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Effort = (typeof EFFORTS)[number];

/** The effort levels each CLI accepts: Copilot's `--reasoning-effort`, Claude's `--effort`; the fake CLI takes none. */
const EFFORTS_BY_AGENT: Record<AgentName, readonly Effort[]> = {
  copilot: EFFORTS,
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  fake: [],
};

export interface ProviderConfig {
  readonly agent: AgentName;
  /** The skill installed from the ref, `skills/<skill>` in the repo; absent means the eval folder's own name. */
  readonly skill?: string;
  readonly model?: string;
  /** The CLI's effort level, one of the levels `EFFORTS_BY_AGENT` lists for the agent. */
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

/** The `config:` of a provider entry in promptfooconfig.yaml. */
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
