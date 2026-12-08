import type { Grader } from './types.ts';
import { judgePrompt, parseVerdict } from './verdict.pure.ts';

export type Ask = (prompt: string) => Promise<string>;

export function judgeGrader(rubric: string, ask: Ask): Grader {
  return async ({ output, files }) => {
    try {
      return parseVerdict(await ask(judgePrompt(rubric, output, files)));
    } catch (error) {
      return { pass: false, reason: `judge failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  };
}
