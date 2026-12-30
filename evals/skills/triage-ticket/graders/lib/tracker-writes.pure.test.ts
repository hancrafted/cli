import { describe, expect, it } from 'vitest';

import { isWritingTool, printsOnly, writesToTracker } from './tracker-writes.pure.ts';

const command = (program: string, ...args: string[]) => ({ program, args });

describe('success cases', () => {
  it.each([
    ['an edit', command('gh', 'issue', 'edit', '87')],
    ['a field of the API', command('gh', 'api', 'x', '--raw-field', 'a=b')],
    ['a method glued to its flag', command('curl', '-XDELETE', 'https://api.github.com/x')],
    ['a request of a script', command('python3', '-c', 'requests.patch("https://api.github.com/x")')],
  ])('finds the write in %s', (_name, given) => {
    // ARRANGE
    const expected = true;

    // ACT
    const actual = writesToTracker(given);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['another host', command('curl', '-X', 'POST', 'https://shop.example/x')],
    ['a read with a field', command('gh', 'api', '--method', 'GET', 'x', '-f', 'a=b')],
    ['a group without a verb', command('gh', 'issue')],
  ])('finds no write in %s', (_name, given) => {
    // ARRANGE
    const expected = false;

    // ACT
    const actual = writesToTracker(given);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each([
    ['mcp__github__updateIssue', true],
    ['mcp__github__list_issues', false],
    ['github-mcp-server-issue_write', true],
    ['Bash', false],
  ])('tells whether the tool %s writes', (name, expected) => {
    // ARRANGE
    const tool = name;

    // ACT
    const actual = isWritingTool(tool);

    // ASSERT
    expect(actual).toBe(expected);
  });

  it('takes a script that starts a program for more than a print', () => {
    // ARRANGE
    const scripts = ['print("x")', 'subprocess.run(["x"])'];

    // ACT
    const actual = scripts.map((script) => printsOnly(command('python3', '-c', script)));

    // ASSERT
    expect(actual).toEqual([true, false]);
  });
});
