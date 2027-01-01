import type { AbsolutePath, Command, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { endingEveryError, execute } from './execute.impure.ts';

const cwd = '/project' as AbsolutePath;
const markdown: Command = { name: 'markdown', summary: 'Check markdown', run: async () => 'answeredNo' };

function recording() {
  const errors: string[] = [];
  const io: Io = { out: () => undefined, err: (text) => void errors.push(text), readStdin: async () => '' };
  return { io, errors };
}

describe('success cases', () => {
  it.each([
    [['markdown'], 'answeredNo'],
    [['version'], 'succeeded'],
    [['--help'], 'succeeded'],
  ])('ends %j as %s', async (argv, expected) => {
    // ARRANGE
    const { io } = recording();
    // ACT
    const actual = await execute(argv, [markdown], { io, cwd });
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it('ends an error that nobody caught as environmentFailed, names it and says what to do', async () => {
    // ARRANGE
    const { io, errors } = recording();
    const work = () => Promise.reject(new Error('the folder is gone'));
    // ACT
    const actual = await endingEveryError(io, work);
    // ASSERT
    expect(actual).toBe('environmentFailed');
    expect(errors.join('')).toMatch(/^hancrafted: unexpected error: the folder is gone\nFix the cause and run /);
  });

  it('ends an unknown command as invalidCall', async () => {
    // ARRANGE
    const { io } = recording();
    // ACT
    const actual = await execute(['nope'], [markdown], { io, cwd });
    // ASSERT
    expect(actual).toBe('invalidCall');
  });
});

describe('edge cases', () => {
  it('ends a call without a command as helpShown', async () => {
    // ARRANGE
    const { io } = recording();
    // ACT
    const actual = await execute([], [markdown], { io, cwd });
    // ASSERT
    expect(actual).toBe('helpShown');
  });

  it('names a thrown value that is no Error', async () => {
    // ARRANGE
    const { io, errors } = recording();
    const thrown: unknown = 'plain words';
    // ACT
    const actual = await endingEveryError(io, () => Promise.reject(thrown));
    // ASSERT
    expect(actual).toBe('environmentFailed');
    expect(errors.join('')).toContain('unexpected error: plain words\n');
  });
});
