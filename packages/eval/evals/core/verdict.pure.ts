import type { GradeResult } from './types.ts';

const VERDICT_LINE = /^\W*(pass|fail)\W*:\s*(.*?)\W*$/i;

export function judgePrompt(rubric: string, output: string): string {
  return [
    'You grade one agent run against a rubric.',
    'Reply with one final line, either "PASS: <reason>" or "FAIL: <reason>", one sentence, no other verdict lines.',
    '',
    'Rubric:',
    rubric,
    '',
    'Agent output:',
    output,
  ].join('\n');
}

export function parseVerdict(reply: string): GradeResult {
  const verdicts = reply
    .split('\n')
    .map((line) => VERDICT_LINE.exec(line.trim()))
    .filter((match): match is RegExpExecArray => match !== null);
  const last = verdicts.at(-1);
  if (last === undefined) return { pass: false, reason: `no verdict line in the judge's reply` };
  return { pass: last[1].toLowerCase() === 'pass', reason: last[2] };
}
