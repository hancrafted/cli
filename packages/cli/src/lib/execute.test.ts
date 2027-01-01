import type { FailureWatcher } from '@hancrafted/host';
import type { AbsolutePath, Command, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { endingEveryError, execute } from './execute.impure.ts';
import type { RunningProcess } from './execute.types.ts';

const cwd = '/project' as AbsolutePath;
const markdown: Command = { name: 'markdown', summary: 'Check markdown', run: async () => 'answeredNo' };

function recording() {
  const errors: string[] = [];
  const io: Io = { out: () => undefined, err: (text) => void errors.push(text), readStdin: async () => '' };
  return { io, errors };
}

function recordingProcess() {
  const { io, errors } = recording();
  const ends: Outcome[] = [];
  const stops: Outcome[] = [];
  const watchers: FailureWatcher[] = [];
  const running: RunningProcess = {
    io,
    watchFailures: (watcher) => void watchers.push(watcher),
    endAs: (outcome) => void ends.push(outcome),
    stopAs: (outcome) => void stops.push(outcome),
  };
  const raise = (failure: keyof FailureWatcher, message: string) =>
    watchers.forEach((watcher) => watcher[failure](new Error(message)));
  return { running, errors, stops, endedAs: () => ends.at(-1), raise };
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
    const { running, errors, endedAs } = recordingProcess();
    const work = () => Promise.reject(new Error('the folder is gone'));
    // ACT
    await endingEveryError(running, work);
    // ASSERT
    expect(endedAs()).toBe('environmentFailed');
    expect(errors.join('')).toMatch(/^hancrafted: unexpected error: the folder is gone\nFix the cause and run /);
  });

  it('stops at once as environmentFailed for an error raised as an event, and names it', async () => {
    // ARRANGE
    const { running, errors, stops, raise } = recordingProcess();
    void endingEveryError(running, () => new Promise<Outcome>(() => undefined));
    // ACT
    raise('uncaught', 'the child is gone');
    // ASSERT
    expect(stops).toEqual(['environmentFailed']);
    expect(errors.join('')).toMatch(/^hancrafted: unexpected error: the child is gone\nFix the cause and run /);
  });

  it.each([
    ['a yes', 'succeeded' as const],
    ['a no', 'answeredNo' as const],
  ])('ends %s that the reader did not get in full as environmentFailed, without a stack', async (_answer, outcome) => {
    // ARRANGE
    const { running, errors, endedAs, raise } = recordingProcess();
    await endingEveryError(running, async () => outcome);
    // ACT
    raise('lostOutput', 'write EPIPE');
    // ASSERT
    expect(endedAs()).toBe('environmentFailed');
    expect(errors.join('')).toMatch(/^hancrafted: the output could not be written in full: write EPIPE\n.+\n$/);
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
    const { running, errors, endedAs } = recordingProcess();
    const thrown: unknown = 'plain words';
    // ACT
    await endingEveryError(running, () => Promise.reject(thrown));
    // ASSERT
    expect(endedAs()).toBe('environmentFailed');
    expect(errors.join('')).toContain('unexpected error: plain words\n');
  });

  it('lets the work go on after lost output, and says so once', async () => {
    // ARRANGE
    const { running, errors, stops, endedAs, raise } = recordingProcess();
    const work = async (): Promise<Outcome> => {
      raise('lostOutput', 'write EPIPE');
      raise('lostOutput', 'write EPIPE');
      return 'succeeded';
    };
    // ACT
    await endingEveryError(running, work);
    // ASSERT
    expect([stops, endedAs(), errors.length]).toEqual([[], 'environmentFailed', 1]);
  });

  it('keeps the outcome of a signal when the reader stopped too', async () => {
    // ARRANGE
    const { running, endedAs, raise } = recordingProcess();
    await endingEveryError(running, async () => 'interrupted');
    // ACT
    raise('lostOutput', 'write EPIPE');
    // ASSERT
    expect(endedAs()).toBe('interrupted');
  });
});
