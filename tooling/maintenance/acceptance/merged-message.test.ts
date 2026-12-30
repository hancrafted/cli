import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Outcome, REPOSITORY, temporaryFolder } from '../../suites/acceptance/support/hancrafted.ts';
import { runShell, smallProject } from '../../suites/acceptance/support/project.ts';

const settings = JSON.parse(readFileSync(join(REPOSITORY, '.claude/settings.json'), 'utf8')) as {
  hooks: { UserPromptSubmit: { hooks: { command: string }[] }[] };
};
const COMMANDS = settings.hooks.UserPromptSubmit.flatMap(({ hooks }) => hooks.map(({ command }) => command));

const submit = (input: string): Outcome[] => {
  const project = smallProject({});
  return COMMANDS.map((command) =>
    runShell(command, { cwd: temporaryFolder(), env: { CLAUDE_PROJECT_DIR: project }, input }),
  );
};
const answerTo = (prompt: string): string =>
  submit(JSON.stringify({ prompt }))
    .map(({ stdout }) => stdout)
    .join('');

describe('success cases', () => {
  it.each(['merged', 'merged.', ' Merged!\n'])('asks for the cleanup skill when the whole message is %j', (prompt) => {
    // ARRANGE
    const skill = '`cleanup` skill';

    // ACT
    const answer = answerTo(prompt);

    // ASSERT
    expect(answer).toContain(skill);
  });
});

describe('failure cases', () => {
  it('asks for nothing when the input cannot be read', () => {
    // ARRANGE
    const input = 'merged';

    // ACT
    const outcomes = submit(input);

    // ASSERT
    expect(outcomes.map(({ stdout }) => stdout).join('')).toBe('');
  });
});

describe('edge cases', () => {
  it.each(['merged, now open the next one', 'is it merged?', 'unmerged', ''])(
    'asks for no cleanup when the message is %j',
    (prompt) => {
      // ARRANGE
      const nothing = '';

      // ACT
      const answer = answerTo(prompt);

      // ASSERT
      expect(answer).toBe(nothing);
    },
  );

  it('looks only at what the user wrote and not at the reminders of the host harness', () => {
    // ARRANGE
    const reminder = '<system-reminder>\nThe pull request was merged.\n</system-reminder>\n\n';
    const skill = '`cleanup` skill';

    // ACT
    const answers = [answerTo(`${reminder}merged`), answerTo(`${reminder}go on`)];

    // ASSERT
    expect(answers[0]).toContain(skill);
    expect(answers[1]).toBe('');
  });
});
