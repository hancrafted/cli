import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Command, Io, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { NOBODY, pushLine } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, settingsReader, settingsText } from '../testing/project-settings.testing.ts';

const cwd = '/project' as AbsolutePath;
const CONFIG = `/project/${CONFIG_FILE}`;
const STAMP = '/project/.git/hancrafted/push-stamp.json';
const FIRST = 'a'.repeat(40);
const SECOND = 'b'.repeat(40);

const pool = grantingPool();

interface Repository {
  head: string;
  config: string;
  dirty: boolean;
  hashes: Record<string, string>;
  failing: boolean;
  duringPlan?: (repository: Repository) => void;
}

const files = {
  '/project/package.json': '{"scripts":{}}',
  [CONFIG]: '{}',
  '/project/package-lock.json': '{}',
  '/project/node_modules/.bin/archgate': '#!/bin/sh',
};

const ok = (stdout = ''): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 0 });

function git(repository: Repository, args: readonly string[]): ProcessResult {
  const names = args.slice(args.indexOf('--') + 1);
  const answers: Record<string, () => string> = {
    'rev-parse': () => {
      if (args.includes('--git-path')) return `${STAMP}\n`;
      if (args.includes('--git-common-dir')) return '/project/.git\n';
      if (args.includes('--verify')) return `${(args.at(-1) ?? '').replace('^{commit}', '')}\n`;
      return `${repository.head}\n`;
    },
    show: () => repository.config,
    'ls-tree': () =>
      names
        .filter((name) => repository.hashes[name] !== undefined)
        .map((name) => `100644 blob ${repository.hashes[name] ?? ''}\t${name}\n`)
        .join(''),
    'merge-base': () => `${FIRST}\n`,
    diff: () => '',
    status: () => (repository.dirty ? ' M src/a.ts\n' : ''),
    'ls-files': () => 'H package.json\n',
    'hash-object': () => names.map((name) => `${repository.hashes[name] ?? 'unknown'}\n`).join(''),
  };
  const answer = answers[args[0] ?? '']?.();
  return answer === undefined ? { code: 1, stdout: '', stderr: '', milliseconds: 0 } : ok(answer);
}

function setup(overrides: Partial<Repository> = {}, seed: MemorySeed = {}) {
  const repository: Repository = {
    head: FIRST,
    config: '{}',
    dirty: false,
    hashes: { [CONFIG_FILE]: 'c1', 'package.json': 'p1', 'package-lock.json': 'l1' },
    failing: false,
    ...overrides,
  };
  const respond = (request: ProcessRequest): ProcessResult => {
    if (request.command === 'git') return git(repository, request.args);
    repository.duringPlan?.(repository);
    return { code: repository.failing ? 1 : 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  const ports = memoryPorts({
    files,
    directories: ['/project/node_modules', '/project/.archgate/adrs'],
    respond,
    ...seed,
  });
  const out: string[] = [];
  const err: string[] = [];
  const reads: string[] = [];
  const stdinOf = (text: string): Io => ({
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    readStdin: async () => {
      reads.push(text);
      return text;
    },
  });
  const readSettings = settingsReader(ports.fs, () => cwd);
  const command: Command = createVerifyCommand({ ...ports, slots: pool }, { readSettings });
  const withoutStamp: Command = createVerifyCommand({ ...ports, slots: pool }, { readSettings, mayStamp: false });
  const run = (argv: string[], stdin = '') => command.run(argv, stdinOf(stdin), placeAt(cwd));
  const runWithoutStamp = (argv: string[], stdin = '') => withoutStamp.run(argv, stdinOf(stdin), placeAt(cwd));
  const steps = () => ports.ran().filter((request) => request.command !== 'git').length;
  const stamp = () => {
    const read = ports.fs.read(STAMP as AbsolutePath);
    return read.kind === 'text'
      ? (JSON.parse(read.text) as { commit: string; inputs: string; steps: string[] })
      : undefined;
  };
  return { repository, run, runWithoutStamp, steps, stamp, out, err, reads };
}

const RERUN = 'runs in a temporary worktree';

describe('success cases', () => {
  describe('verify push', () => {
    it('records the commit and the config, manifest and lockfile it passed on', async () => {
      // ARRANGE
      const { run, stamp } = setup();
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(stamp()).toEqual({
        commit: FIRST,
        inputs: 'c1 hancrafted.config.yaml\np1 package.json\nl1 package-lock.json',
        steps: ['archgate', 'boundaries', 'docs', 'format', 'knip', 'lint', 'mutation', 'slow', 'test', 'typecheck'],
      });
    });

    it('records nothing when the run may not stamp', async () => {
      // ARRANGE
      const { runWithoutStamp, stamp } = setup();
      // ACT
      const code = await runWithoutStamp(['push']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(stamp()).toBeUndefined();
    });

    it('trusts no stamp when the run may not stamp', async () => {
      // ARRANGE
      const { run, runWithoutStamp, out } = setup();
      await run(['push']);
      // ACT
      await runWithoutStamp(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(out.join('')).toContain(RERUN);
    });

    it('lets the pre-push hook through at once when the stamp covers the pushed commit', async () => {
      // ARRANGE
      const { run, steps, out } = setup();
      await run(['push']);
      const before = steps();
      // ACT
      const code = await run(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(code).toBe('succeeded');
      expect(steps()).toBe(before);
      expect(out.join('')).toContain(
        `✔ verify:push: skipped, ${FIRST.slice(0, 12)} already passed with this config and lockfile`,
      );
    });

    it('runs the full plan again for a manual run, whatever the stamp says', async () => {
      // ARRANGE
      const { run, steps } = setup();
      await run(['push']);
      const before = steps();
      // ACT
      await run(['push']);
      // ASSERT
      expect(steps()).toBeGreaterThan(before);
    });
  });
});

describe('failure cases', () => {
  describe('verify push', () => {
    it('reruns the plan in the hook when the stamp is for a different commit', async () => {
      // ARRANGE
      const { repository, run, out } = setup();
      await run(['push']);
      repository.head = SECOND;
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], pushLine(SECOND));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it('reruns the plan in the hook when the commit holds another hancrafted.config.yaml than the stamp', async () => {
      // ARRANGE
      const { repository, run, out } = setup();
      await run(['push']);
      repository.hashes[CONFIG_FILE] = 'c2';
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it.each([
      ['package.json', 'p2'],
      ['package-lock.json', 'l2'],
      ['npm-shrinkwrap.json', 's2'],
      ['pnpm-lock.yaml', 'y2'],
      ['yarn.lock', 'k2'],
      ['bun.lock', 'b2'],
      ['bun.lockb', 'b3'],
    ])('reruns the plan in the hook when the commit holds another %s than the stamp', async (name, hash) => {
      // ARRANGE
      const { repository, run, out } = setup();
      await run(['push']);
      repository.hashes[name] = hash;
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it('writes no stamp when the plan fails, and the hook then reruns the plan', async () => {
      // ARRANGE
      const { run, stamp, out } = setup({ failing: true });
      // ACT
      const code = await run(['push']);
      const hook = await run(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(stamp()).toBeUndefined();
      expect(hook).toBe('environmentFailed');
      expect(out.join('')).toContain(RERUN);
    });

    it('writes no stamp when the working tree had uncommitted changes, which the plan checked instead of the commit', async () => {
      // ARRANGE
      const { run, stamp, out } = setup({ dirty: true });
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(stamp()).toBeUndefined();
      expect(out.join('')).toContain('○ no pass stamp written: the working tree has uncommitted changes');
    });

    it('reruns the plan in the hook for a push to the base branch, which needs the build a manual run skipped', async () => {
      // ARRANGE
      const config = settingsText({ build: { script: 'build', inputFiles: [] } });
      const { run, out } = setup({ config }, { files: { ...files, [CONFIG]: config } });
      await run(['push']);
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], pushLine(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it.each([
      ['the commit', (repository: Repository) => void (repository.head = SECOND)],
      ['the config', (repository: Repository) => void (repository.hashes[CONFIG_FILE] = 'c2')],
    ])('writes no stamp when %s changed while the plan ran', async (_changed, duringPlan) => {
      // ARRANGE
      const { run, stamp } = setup({ duringPlan });
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(stamp()).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('verify push', () => {
    it('lets the hook through for a push to another branch, which needs no step the manual run skipped', async () => {
      // ARRANGE
      const config = settingsText({ build: { script: 'build', inputFiles: [] } });
      const { run, steps } = setup({ config }, { files: { ...files, [CONFIG]: config } });
      await run(['push']);
      const before = steps();
      // ACT
      const code = await run(['push', '--from-hook'], `refs/heads/topic ${FIRST} refs/heads/topic ${NOBODY}\n`);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(steps()).toBe(before);
    });

    it('reads no stdin for a manual run, which has none to give', async () => {
      // ARRANGE
      const { run, reads } = setup();
      // ACT
      await run(['push']);
      // ASSERT
      expect(reads).toEqual([]);
    });

    it('runs the full plan for a manual run even when stdin carries refs that match the stamp', async () => {
      // ARRANGE
      const { run, steps } = setup();
      await run(['push']);
      const before = steps();
      // ACT
      await run(['push'], pushLine(FIRST));
      // ASSERT
      expect(steps()).toBeGreaterThan(before);
    });

    it('verifies nothing in the hook for a push that only deletes a branch, since it pushes no commit', async () => {
      // ARRANGE
      const { repository, run, steps, out } = setup();
      repository.failing = true;
      // ACT
      const code = await run(['push', '--from-hook'], `(delete) ${NOBODY} refs/heads/gone ${SECOND}\n`);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(steps()).toBe(0);
      expect(out.join('')).toContain('nothing to verify, the push only deletes refs');
    });

    it('reads the refs from stdin in the hook and verifies nothing for an empty stdin', async () => {
      // ARRANGE
      const { run, reads, steps, out } = setup({ failing: true, dirty: true });
      // ACT
      const code = await run(['push', '--from-hook'], '');
      // ASSERT
      expect(reads).toEqual(['']);
      expect(code).toBe('succeeded');
      expect(steps()).toBe(0);
      expect(out.join('')).toContain('nothing to verify, git sends no ref');
    });
  });
});
