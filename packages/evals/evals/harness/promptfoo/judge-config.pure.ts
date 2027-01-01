import { isRecord } from '../guards.pure.ts';
import { InvalidCall } from '../invalid-call.pure.ts';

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

export function judgeAgentFrom(name: string | undefined): JudgeAgentName {
  if (name === undefined || name === 'claude') return 'claude';
  if (name === 'copilot') return 'copilot';
  throw new InvalidCall(`EVALS_JUDGE_AGENT takes claude or copilot, got ${name}`);
}
