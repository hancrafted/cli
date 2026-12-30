import { describe, expect, it } from 'vitest';
import type { ProcessResult } from '@hancrafted/kernel';
import { preparationProblem } from './preparation-problem.pure.ts';

const ENDED: ProcessResult = { code: 0, stdout: 'added 3 packages\n', stderr: '', milliseconds: 5, timedOut: false };

describe('success cases', () => {
  it('sees no problem in a command that ends with 0, also with words on its error output', () => {
    // ARRANGE
    const result = { ...ENDED, stderr: 'npm warn old\n' };
    // ACT
    const actual = preparationProblem('npm ci', result);
    // ASSERT
    expect(actual).toBeUndefined();
  });
});

describe('failure cases', () => {
  it.each([
    ['another code', { code: 7 }, 'the prepare command "npm ci" ended with code 7: added 3 packages\nno lockfile'],
    ['a signal', { code: null }, 'the prepare command "npm ci" was ended by a signal: added 3 packages\nno lockfile'],
    [
      'no time left',
      { code: null, timedOut: true },
      'the prepare command "npm ci" did not end in time: added 3 packages\nno lockfile',
    ],
  ])('names the command, the end and the last output for %s', (_name, change, expected) => {
    // ARRANGE
    const result = { ...ENDED, stderr: 'no lockfile\n', ...change };
    // ACT
    const actual = preparationProblem('npm ci', result);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('keeps the last 2,000 characters of a long output, without control characters', () => {
    // ARRANGE
    const result = { ...ENDED, code: 1, stdout: '', stderr: `${'a'.repeat(5000)}\u001bend` };
    // ACT
    const actual = preparationProblem('npm ci', result);
    // ASSERT
    expect(actual).toBe(`the prepare command "npm ci" ended with code 1: ${'a'.repeat(1996)} end`);
  });
});
