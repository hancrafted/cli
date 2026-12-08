import type { GradeResult } from './types.ts';

const VERDICT_LINE = /^\W*(pass|fail)\W*:\s*(.*?)\W*$/i;

const FILES_LIMIT_CHARACTERS = 30_000;

function filesSection(files: Readonly<Record<string, string>>): string[] {
  const entries = Object.entries(files);
  if (entries.length === 0) return [];
  const text = entries.map(([name, content]) => `--- ${name}\n${content}`).join('\n');
  const shown = text.length > FILES_LIMIT_CHARACTERS ? `${text.slice(0, FILES_LIMIT_CHARACTERS)}\n[truncated]` : text;
  return ['', 'Files the run wrote:', shown];
}

export function judgePrompt(rubric: string, output: string, files: Readonly<Record<string, string>> = {}): string {
  return [
    'You grade one agent run against a rubric.',
    'Reply with one final line, either "PASS: <reason>" or "FAIL: <reason>", one sentence, no other verdict lines.',
    '',
    'Rubric:',
    rubric,
    '',
    'Agent output:',
    output,
    ...filesSection(files),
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
