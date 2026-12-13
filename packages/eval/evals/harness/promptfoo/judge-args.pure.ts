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

export const judgeArgs = (prompt: string, model: string | undefined): string[] => [
  '-p',
  prompt,
  '--output-format',
  'text',
  '--tools',
  '',
  '--no-session-persistence',
  '--setting-sources',
  'project',
  ...(model === undefined ? [] : ['--model', model]),
];
