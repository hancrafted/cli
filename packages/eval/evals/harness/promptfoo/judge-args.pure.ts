import { isRecord } from '../guards.pure.ts';

export interface JudgeConfig {
  readonly model?: string;
}

/** The `config:` of the judge provider entry in promptfooconfig.yaml. */
export function parseJudgeConfig(value: unknown): JudgeConfig {
  if (value === undefined) return {};
  if (isRecord(value) && (value.model === undefined || typeof value.model === 'string')) {
    return typeof value.model === 'string' ? { model: value.model } : {};
  }
  throw new Error('judge config takes an optional model, a string');
}

/** One headless `claude -p` call: no tools, no saved session, no user settings, so a judge never touches the repo. */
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
