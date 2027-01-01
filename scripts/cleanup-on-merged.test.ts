import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const settings = JSON.parse(readFileSync('.claude/settings.json', 'utf8')) as {
  hooks: { UserPromptSubmit: { hooks: { command: string }[] }[] };
};
const COMMAND = settings.hooks.UserPromptSubmit[0]?.hooks[0]?.command ?? '';
const REQUEST =
  'The user\'s whole message is "merged": the pull request of this conversation has merged. Invoke the `cleanup` skill for it now.\n';

function submit(input: string): { code: number | null; out: string } {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() };
  const result = spawnSync('sh', ['-c', COMMAND], { cwd: '/', encoding: 'utf8', env, input });
  return { code: result.status, out: result.stdout };
}

const submitPrompt = (prompt: string): { code: number | null; out: string } => submit(JSON.stringify({ prompt }));

describe('success cases', () => {
  it.each(['merged', 'Merged', ' merged\n', 'merged.', 'merged!'])('asks for the cleanup skill on %j', (prompt) => {
    // ARRANGE
    const expected = { code: 0, out: REQUEST };

    // ACT
    const answer = submitPrompt(prompt);

    // ASSERT
    expect(answer).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('fails without a cleanup request when the input is not JSON', () => {
    // ARRANGE
    const expected = { code: 1, out: '' };

    // ACT
    const answer = submit('merged');

    // ASSERT
    expect(answer).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('ignores the reminders that the desktop app puts around the message', () => {
    // ARRANGE
    const reminder = "<system-reminder>\nThis session's pull request was merged.\n</system-reminder>\n\n";
    const expected = { code: 0, out: REQUEST };

    // ACT
    const answer = submitPrompt(`${reminder}${reminder}merged`);

    // ASSERT
    expect(answer).toEqual(expected);
  });

  it.each([
    'merged, now open the next one',
    'is it merged?',
    'unmerged',
    '',
    '<system-reminder>merged</system-reminder>',
  ])('stays silent on %j', (prompt) => {
    // ARRANGE
    const expected = { code: 0, out: '' };

    // ACT
    const answer = submitPrompt(prompt);

    // ASSERT
    expect(answer).toEqual(expected);
  });
});
