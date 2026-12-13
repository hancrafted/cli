import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type {
  AbsolutePath,
  Command,
  Io,
  Lease,
  LeaseId,
  ProcessRequest,
  ProcessResult,
  SlotPool,
} from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createVerifyCommand } from '../index.ts';

const cwd = '/project' as AbsolutePath;
const STAMP = '/project/.git/hancrafted/push-stamp.json';
const FIRST = 'a'.repeat(40);
const SECOND = 'b'.repeat(40);
const NOBODY = '0'.repeat(40);

const pool: SlotPool = {
  acquire: async () =>
    ({ id: 'l' as LeaseId, cpu: 2, timeoutScale: 1, environment: {}, release: () => undefined }) satisfies Lease,
  snapshot: () => ({ bounded: true, capacity: 4, holders: [], waiting: [] }),
};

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
  '/project/harness.config.json': '{}',
  '/project/package-lock.json': '{}',
  '/project/node_modules/.bin/archgate': '#!/bin/sh',
};

const ok = (stdout = ''): ProcessResult => ({ code: 0, stdout, stderr: '', milliseconds: 0 });

type GitAnswer = (repository: Repository, args: readonly string[]) => string;

const GIT_ANSWERS: readonly (readonly [string, GitAnswer])[] = [
  ['rev-parse --path-format=absolute --git-path hancrafted/push-stamp.json', () => `${STAMP}\n`],
  ['rev-parse HEAD', (repository) => `${repository.head}\n`],
  ['show ', (repository) => repository.config],
  [
    'ls-tree ',
    (repository, args) =>
      args
        .slice(args.indexOf('--') + 1)
        .filter((name) => repository.hashes[name] !== undefined)
        .map((name) => `100644 blob ${repository.hashes[name] ?? ''}\t${name}\n`)
        .join(''),
  ],
  ['rev-parse --verify --quiet origin/main^{commit}', () => `${FIRST}\n`],
  ['rev-parse --verify --quiet ', (_repository, args) => `${(args[3] ?? '').replace('^{commit}', '')}\n`],
  ['merge-base ', () => `${FIRST}\n`],
  ['diff --name-only ', () => ''],
  [
    'status --porcelain --untracked-files=all --ignore-submodules=none',
    (repository) => (repository.dirty ? ' M src/a.ts\n' : ''),
  ],
  ['ls-files -v', () => 'H package.json\n'],
  [
    'hash-object ',
    (repository, args) =>
      args
        .slice(args.indexOf('--') + 1)
        .map((name) => `${repository.hashes[name] ?? 'unknown'}\n`)
        .join(''),
  ],
];

function git(repository: Repository, args: readonly string[]): ProcessResult {
  const line = args.join(' ');
  const answer = GIT_ANSWERS.find(([key]) => line === key || (key.endsWith(' ') && line.startsWith(key)));
  return answer === undefined ? { code: 1, stdout: '', stderr: '', milliseconds: 0 } : ok(answer[1](repository, args));
}

function setup(overrides: Partial<Repository> = {}, seed: MemorySeed = {}) {
  const repository: Repository = {
    head: FIRST,
    config: '{}',
    dirty: false,
    hashes: { 'harness.config.json': 'c1', 'package.json': 'p1', 'package-lock.json': 'l1' },
    failing: false,
    ...overrides,
  };
  const respond = (request: ProcessRequest): ProcessResult => {
    if (request.command === 'git') return git(repository, request.args);
    repository.duringPlan?.(repository);
    return { code: repository.failing ? 1 : 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  const ports = memoryPorts({ files, directories: ['/project/node_modules'], respond, ...seed });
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
  const command: Command = createVerifyCommand({ ...ports, slots: pool });
  const run = (argv: string[], stdin = '') => command.run(argv, stdinOf(stdin), cwd);
  const steps = () => ports.ran().filter((request) => request.command !== 'git').length;
  const stamp = () => {
    const read = ports.fs.read(STAMP as AbsolutePath);
    return read.kind === 'text'
      ? (JSON.parse(read.text) as { commit: string; inputs: string; steps: string[] })
      : undefined;
  };
  return { repository, run, steps, stamp, out, err, reads };
}

const RERUN = 'runs in a temporary worktree';

const hookInput = (commit: string): string => `refs/heads/main ${commit} refs/heads/main ${NOBODY}\n`;

describe('success cases', () => {
  describe('verify push', () => {
    it('records the commit and the config, manifest and lockfile it passed on', async () => {
      // ARRANGE
      const { run, stamp } = setup();
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe(0);
      expect(stamp()).toEqual({
        commit: FIRST,
        inputs: 'c1 harness.config.json\np1 package.json\nl1 package-lock.json',
        steps: ['archgate', 'boundaries', 'docs', 'format', 'knip', 'lint', 'mutation', 'slow', 'test', 'typecheck'],
      });
    });

    it('lets the pre-push hook through at once when the stamp covers the pushed commit', async () => {
      // ARRANGE
      const { run, steps, out } = setup();
      await run(['push']);
      const before = steps();
      // ACT
      const code = await run(['push', '--from-hook'], hookInput(FIRST));
      // ASSERT
      expect(code).toBe(0);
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
      await run(['push', '--from-hook'], hookInput(SECOND));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it('reruns the plan in the hook when the commit holds another harness.config.json than the stamp', async () => {
      // ARRANGE
      const { repository, run, out } = setup();
      await run(['push']);
      repository.hashes['harness.config.json'] = 'c2';
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], hookInput(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it.each([
      ['package.json', 'p2'],
      ['package-lock.json', 'l2'],
    ])('reruns the plan in the hook when the commit holds another %s than the stamp', async (name, hash) => {
      // ARRANGE
      const { repository, run, out } = setup();
      await run(['push']);
      repository.hashes[name] = hash;
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], hookInput(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it('writes no stamp when the plan fails, and the hook then reruns the plan', async () => {
      // ARRANGE
      const { run, stamp, out } = setup({ failing: true });
      // ACT
      const code = await run(['push']);
      const hook = await run(['push', '--from-hook'], hookInput(FIRST));
      // ASSERT
      expect(code).toBe(1);
      expect(stamp()).toBeUndefined();
      expect(hook).toBe(1);
      expect(out.join('')).toContain(RERUN);
    });

    it('writes no stamp when the working tree had uncommitted changes, which the plan checked instead of the commit', async () => {
      // ARRANGE
      const { run, stamp, out } = setup({ dirty: true });
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe(0);
      expect(stamp()).toBeUndefined();
      expect(out.join('')).toContain('○ no pass stamp written: the working tree has uncommitted changes');
    });

    it('reruns the plan in the hook for a push to the base branch, which needs the build a manual run skipped', async () => {
      // ARRANGE
      const config = '{"buildScript":"build"}';
      const { run, out } = setup({ config }, { files: { ...files, '/project/harness.config.json': config } });
      await run(['push']);
      const printed = out.length;
      // ACT
      await run(['push', '--from-hook'], hookInput(FIRST));
      // ASSERT
      expect(out.slice(printed).join('')).toContain(RERUN);
    });

    it.each([
      ['the commit', (repository: Repository) => void (repository.head = SECOND)],
      ['the config', (repository: Repository) => void (repository.hashes['harness.config.json'] = 'c2')],
    ])('writes no stamp when %s changed while the plan ran', async (_changed, duringPlan) => {
      // ARRANGE
      const { run, stamp } = setup({ duringPlan });
      // ACT
      const code = await run(['push']);
      // ASSERT
      expect(code).toBe(0);
      expect(stamp()).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('verify push', () => {
    it('lets the hook through for a push to another branch, which needs no step the manual run skipped', async () => {
      // ARRANGE
      const config = '{"buildScript":"build"}';
      const { run, steps } = setup({ config }, { files: { ...files, '/project/harness.config.json': config } });
      await run(['push']);
      const before = steps();
      // ACT
      const code = await run(['push', '--from-hook'], `refs/heads/topic ${FIRST} refs/heads/topic ${NOBODY}\n`);
      // ASSERT
      expect(code).toBe(0);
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
      await run(['push'], hookInput(FIRST));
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
      expect(code).toBe(0);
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
      expect(code).toBe(0);
      expect(steps()).toBe(0);
      expect(out.join('')).toContain('nothing to verify, git sends no ref');
    });
  });
});
