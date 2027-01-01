import { describe, expect, it } from 'vitest';
import { type Case, prepare } from './cases.ts';
import { temporaryFolder, writeFiles } from './hancrafted.ts';
import { linesInAnyOrder } from './open-text.ts';

function caseWithLines(setting: string): Case {
  const folder = temporaryFolder();
  writeFiles(folder, { 'case.yaml': `title: a case\nrun: 'true'\nexit: 0\n${setting}\n`, 'stdout.txt': 'a\nb\n' });
  return { title: 'a case', suite: folder, folder };
}

describe('success cases', () => {
  it.each(['', 'lines: in any order'])('accepts the setting %j', (setting) => {
    // ARRANGE
    const testCase = caseWithLines(setting);

    // ACT
    const prepared = prepare(testCase);

    // ASSERT
    expect(prepared.expected.stdout).toBe('a\nb\n');
  });

  it.each([
    ['b\na\n', 'a\nb\n'],
    ['b\na', 'a\nb'],
    ['\na\n\nb\n', 'a\nb\n\n\n'],
    ['b\n7 ms\n', '{{any}} ms\nb\n'],
  ])('accepts %j for %j', (actual, expected) => {
    // ARRANGE
    const text = actual;

    // ACT
    const shown = linesInAnyOrder(text, expected);

    // ASSERT
    expect(shown).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['lines: in order', 'lines: true', 'lines:', 'lines: In any order'])('refuses the setting %j', (setting) => {
    // ARRANGE
    const testCase = caseWithLines(setting);

    // ACT
    const preparing = () => prepare(testCase);

    // ASSERT
    expect(preparing).toThrow('lines must be "in any order"');
  });

  it.each([
    ['\na\nb', 'a\nb\n'],
    ['a\nb', 'a\nb\n'],
    ['a\nb\n', '\na\nb'],
    ['a\nb', 'a\n{{any}}\n'],
  ])('shows the difference between %j and %j', (actual, expected) => {
    // ARRANGE
    const text = actual;

    // ACT
    const shown = linesInAnyOrder(text, expected);

    // ASSERT
    expect(shown).not.toBe(expected);
  });
});

describe('edge cases', () => {
  it.each([
    ['', '\n'],
    ['a\n\nb\n', 'a\nb\n'],
  ])('counts an empty line, so %j is not %j', (actual, expected) => {
    // ARRANGE
    const text = actual;

    // ACT
    const shown = linesInAnyOrder(text, expected);

    // ASSERT
    expect(shown).not.toBe(expected);
  });
});
