import { isRecord } from '../guards.pure.ts';

const JUDGE_AGENTS = ['claude', 'copilot'] as const;
export type JudgeAgentName = (typeof JUDGE_AGENTS)[number];

export interface JudgeConfig {
  readonly agent?: JudgeAgentName;
  readonly model?: string;
}

const REFUSAL = 'judge config takes an optional agent (claude or copilot) and an optional model, a string';

const isJudgeAgent = (value: unknown): value is JudgeAgentName => JUDGE_AGENTS.some((name) => name === value);

const isOptionalJudgeAgent = (value: unknown): value is JudgeAgentName | undefined =>
  value === undefined || isJudgeAgent(value);

const isOptionalModel = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === 'string';

export function parseJudgeConfig(value: unknown = {}): JudgeConfig {
  if (!isRecord(value)) throw new Error(REFUSAL);
  const { agent, model } = value;
  if (!isOptionalJudgeAgent(agent) || !isOptionalModel(model)) throw new Error(REFUSAL);
  return { ...(agent === undefined ? {} : { agent }), ...(model === undefined ? {} : { model }) };
}

const COPILOT_MODELS: Readonly<Record<string, string>> = {
  sonnet: 'claude-sonnet-5.5',
  opus: 'claude-opus-5.5',
  haiku: 'claude-haiku-5.5',
};

export function judgeAgentFrom(name: string | undefined): JudgeAgentName {
  if (name === undefined) return 'claude';
  if (isJudgeAgent(name)) return name;
  throw new Error(`EVALS_JUDGE_AGENT takes claude or copilot, got ${name}`);
}

export const copilotModelFor = (model: string | undefined): string | undefined =>
  model === undefined ? undefined : (COPILOT_MODELS[model] ?? model);
