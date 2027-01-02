import type { ExitCodes } from '@hancrafted/config';
import type { FailureWatcher } from '@hancrafted/host';
import { type MemorySeed, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Command, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import type { CallSettings } from './compose.types.ts';
import { endingEveryError, execute } from './execute.impure.ts';
import type { RunningProcess, Surroundings } from './execute.types.ts';

const cwd = '/project' as AbsolutePath;
const markdown: Command = { name: 'markdown', summary: 'Check markdown', run: async () => 'answeredNo' };
const verify: Command = {
  name: 'verify',
  summary: 'Run the gate',
  run: async (argv, io, place) => {
    io.out(JSON.stringify({ argv, place }));
    return 'succeeded';
  },
};

function recording() {
  const errors: string[] = [];
  const said: string[] = [];
  const io: Io = {
    out: (text) => void said.push(text),
    err: (text) => void errors.push(text),
    readStdin: async () => '',
  };
  return { io, errors, said };
}

function withFiles(io: Io, files: MemorySeed['files'] = {}, chosen: ExitCodes[] = []): Surroundings {
  return {
    io,
    fs: memoryPorts({ files: { '/project/README.md': '# Shop', ...files } }).fs,
    cwd,
    commandsWith: () => [markdown, verify],
    useExitCodes: (exitCodes) => void chosen.push(exitCodes),
  };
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
    const actual = await execute(argv, withFiles(io));
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('hands a command the folder after --root and what the call named, without the two options', async () => {
    // ARRANGE
    const { io, said } = recording();
    const files = { '/project/shop/a.md': '', '/project/shop.yaml': 'project: { baseBranch: main }' };
    const named = { root: 'shop', config: 'shop.yaml' };
    // ACT
    const actual = await execute(
      ['verify', '--root', 'shop', 'quick', '--config', 'shop.yaml', '--dry-run'],
      withFiles(io, files),
    );
    // ASSERT
    expect(actual).toBe('succeeded');
    expect(JSON.parse(said.join(''))).toEqual({
      argv: ['quick', '--dry-run'],
      place: { cwd, root: '/project/shop', named },
    });
  });

  it('sets the exit codes of the config before the command runs', async () => {
    // ARRANGE
    const { io } = recording();
    const chosen: ExitCodes[] = [];
    // ACT
    await execute(
      ['verify'],
      withFiles(io, { '/project/hancrafted.config.yaml': 'exitCodes: { answeredNo: 7 }' }, chosen),
    );
    // ASSERT
    expect(chosen.map(({ answeredNo }) => answeredNo)).toEqual([7]);
  });

  it.each([[['version']], [['--help']], [['verify', '--help']], [['markdown', 'assess', '--hook']]])(
    'answers %j without the config',
    async (argv) => {
      // ARRANGE
      const { io, errors } = recording();
      const chosen: ExitCodes[] = [];
      // ACT
      await execute(argv, withFiles(io, { '/project/hancrafted.config.yaml': 'wrong: 1' }, chosen));
      // ASSERT
      expect([errors, chosen]).toEqual([[], []]);
    },
  );

  it.each([
    [['verify'], true],
    [['verify', '--config', 'README.yaml'], false],
  ])('lets %j write a pass stamp: %s', async (argv, expected) => {
    // ARRANGE
    const { io } = recording();
    const asked: CallSettings[] = [];
    const surroundings = withFiles(io, { '/project/README.yaml': 'project: { baseBranch: main }' });
    const commandsWith = (settings: CallSettings) => [verify].filter(() => asked.push(settings) > 0);
    // ACT
    await execute(argv, { ...surroundings, commandsWith });
    // ASSERT
    expect(asked.map(({ mayStamp }) => mayStamp)).toEqual([expected]);
  });
});

describe('failure cases', () => {
  it('refuses a folder after --root that does not exist, and names it', async () => {
    // ARRANGE
    const { io, errors, said } = recording();
    const files = { '/project/shop.yaml': 'project: { baseBranch: main }' };
    // ACT
    const actual = await execute(['verify', '--root', 'nowhere', '--config', 'shop.yaml'], withFiles(io, files));
    // ASSERT
    expect([actual, said]).toEqual(['invalidCall', []]);
    expect(errors.join('')).toBe('hancrafted verify: --root nowhere is not a folder that exists; name one that does\n');
  });

  it.each([['verify'], ['init'], ['update']])('names the missing folder and not the config in it: %s', async (name) => {
    // ARRANGE
    const { io, errors } = recording();
    const init: Command = { ...verify, name: 'init' };
    const update: Command = { ...verify, name: 'update' };
    const surroundings = { ...withFiles(io), commandsWith: () => [verify, init, update] };
    // ACT
    const actual = await execute([name, '--root', 'shop', '--config', 'shop/hancrafted.config.yaml'], surroundings);
    // ASSERT
    expect(actual).toBe('invalidCall');
    expect(errors).toEqual([`hancrafted ${name}: --root shop is not a folder that exists; name one that does\n`]);
  });

  it('refuses a missing config for init render, which creates none there', async () => {
    // ARRANGE
    const { io, errors } = recording();
    const argv = ['init', 'render', 'out', '--config', 'hancrafted.config.yaml'];
    // ACT
    const actual = await execute(argv, withFiles(io));
    // ASSERT
    expect([actual, errors]).toEqual(['invalidCall', ['hancrafted.config.yaml:1: does not exist\n']]);
  });

  it.each([[['verify']], [[]], [['nope']]])('refuses %j with a broken config', async (argv) => {
    // ARRANGE
    const { io, errors, said } = recording();
    // ACT
    const actual = await execute(argv, withFiles(io, { '/project/hancrafted.config.yaml': 'wrong: 1' }));
    // ASSERT
    expect([actual, said]).toEqual(['invalidCall', []]);
    expect(errors.join('')).toMatch(/^hancrafted\.config\.yaml:1: .*wrong.*\n$/);
  });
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
    const actual = await execute(['nope'], withFiles(io));
    // ASSERT
    expect(actual).toBe('invalidCall');
  });
});

describe('edge cases', () => {
  it.each([
    [['verify', 'push', '--from-hook'], 'succeeded', []],
    [['verify', 'push'], 'invalidCall', ['hancrafted.config.yaml']],
    [['verify', 'push', '--from-hook', '--config', 'other.yaml'], 'invalidCall', ['other.yaml']],
  ])(
    'leaves a broken config of the checkout to a hook, which reads the one of the commit: %j',
    async (argv, ...rest) => {
      // ARRANGE
      const { io, errors } = recording();
      const files = { '/project/hancrafted.config.yaml': 'wrong: 1', '/project/other.yaml': 'wrong: 1' };
      // ACT
      const actual = await execute(argv, withFiles(io, files));
      // ASSERT
      expect([actual, errors.map((text) => text.split(':', 1)[0])]).toEqual(rest);
    },
  );

  it('ends a call without a command as helpShown', async () => {
    // ARRANGE
    const { io } = recording();
    // ACT
    const actual = await execute([], withFiles(io));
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
