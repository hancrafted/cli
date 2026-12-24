import { isRecord } from '../guards.pure.ts';

export interface JudgeConfig {
  readonly model?: string;
}

export function parseJudgeConfig(value: unknown): JudgeConfig {
  if (value === undefined) return {};
  if (isRecord(value) && (value.model === undefined || typeof value.model === 'string')) {
    return typeof value.model === 'string' ? { model: value.model } : {};
  }
  throw new Error('judge config takes an optional model, a string');
}

export type JudgeAgentName = 'claude' | 'copilot';

const COPILOT_MODELS: Readonly<Record<string, string>> = {
  sonnet: 'claude-sonnet-5.5',
  opus: 'claude-opus-5.5',
  haiku: 'claude-haiku-5.5',
};

export function judgeAgentFrom(name: string | undefined): JudgeAgentName {
  if (name === undefined || name === 'claude') return 'claude';
  if (name === 'copilot') return 'copilot';
  throw new Error(`EVALS_JUDGE_AGENT takes claude or copilot, got ${name}`);
}

export const copilotModelFor = (model: string | undefined): string | undefined =>
  model === undefined ? undefined : (COPILOT_MODELS[model] ?? model);
