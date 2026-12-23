import { isRecord } from '../guards.pure.ts';

const JUDGE_AGENTS = ['claude', 'copilot'] as const;
export type JudgeAgentName = (typeof JUDGE_AGENTS)[number];

export interface JudgeConfig {
  readonly agent: JudgeAgentName;
  readonly model?: string;
}

const REFUSAL = 'judge config takes an optional agent (claude or copilot) and an optional model, a string';

const isJudgeAgent = (value: unknown): value is JudgeAgentName => JUDGE_AGENTS.some((name) => name === value);

const isOptionalModel = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === 'string';

export function parseJudgeConfig(value: unknown = {}): JudgeConfig {
  if (!isRecord(value)) throw new Error(REFUSAL);
  const { agent = 'claude', model } = value;
  if (!isJudgeAgent(agent) || !isOptionalModel(model)) throw new Error(REFUSAL);
  return { agent, ...(model === undefined ? {} : { model }) };
}
