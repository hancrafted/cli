import type { ProcessResult } from '@hancrafted/kernel';
import { visibleText } from './visible-text.pure.ts';

const LONGEST_END = 2000;

function endingOf({ code, timedOut }: ProcessResult): string | undefined {
  if (timedOut === true) return 'did not end in time';
  if (code === null) return 'was ended by a signal';
  return code === 0 ? undefined : `ended with code ${code}`;
}

export function preparationProblem(command: string, result: ProcessResult): string | undefined {
  const ending = endingOf(result);
  if (ending === undefined) return undefined;
  const output = visibleText(`${result.stdout}${result.stderr}`).trim().slice(-LONGEST_END);
  return `the prepare command ${JSON.stringify(command)} ${ending}: ${output}`;
}
