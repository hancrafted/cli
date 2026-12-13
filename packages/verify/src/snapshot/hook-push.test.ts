import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io, Lease, LeaseId, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createVerifyCommand } from '../index.ts';

const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];
const NOBODY = '0'.repeat(40);
const GUARD = [
  'test ! -e broken.txt',
  'test -e node_modules/dep/index.js',
  'test "$(cd node_modules/ws && pwd -P)" = "$(pwd -P)/packages/ws"',
].join(' && ');
let root: string;
let main: AbsolutePath;
let state: AbsolutePath;
let log: string;

const requests: SlotRequest[] = [];
const pool: SlotPool = {
  acquire: async (request) => {
    requests.push(request);
    return { id: 'l' as LeaseId, cpu: 1, timeoutScale: 1, environment: {}, release: () => undefined } satisfies Lease;
  },
  snapshot: () => ({ bounded: false, capacity: 1, holders: [], waiting: [] }),
};

function testPorts() {
  const real = nodePorts();
  return {
    ...real,
    proc: { ...real.proc, which: () => undefined },
    machine: { ...real.machine, stateDirectory: state },
  };
}

async function git(...args: string[]): Promise<string> {
  const ports = testPorts();
  const environment = ports.machine.baseEnvironment();
  const request = { command: 'git', args: [...IDENTITY, ...args], cwd: main, environment } as const;
  return (await ports.proc.run({ ...request, output: 'capture' })).stdout.trim();
}

async function verifyPush(argv: string[], stdin = ''): Promise<{ code: number; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => stdin };
  const code = await createVerifyCommand({ ...testPorts(), slots: pool }).run(argv, io, main);
  return { code, out: printed.join('') };
}

const write = (file: string, text: string): void => writeFileSync(path.join(main, file), text);
const line = (commit: string, ref: string): string => `${ref} ${commit} ${ref} ${NOBODY}\n`;
const ranIn = (): string[] => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
const worktrees = (): string => path.join(state, 'verify-worktrees');
const leftovers = (): string[] => (existsSync(worktrees()) ? readdirSync(worktrees()) : []);

async function commitAll(message: string): Promise<string> {
  await git('add', '.');
  await git('commit', '--quiet', '-m', message);
  return git('rev-parse', 'HEAD');
}

async function guardWith(script: string): Promise<string> {
  const guard = {
    name: 'guard',
    command: 'sh',
    args: ['-c', `pwd -P >> ${log}; ${script}`],
    plans: ['push'],
    phase: 1,
  };
  write('harness.config.json', `${JSON.stringify({ extraVerifySteps: [guard] })}\n`);
  return commitAll('guard');
}

beforeEach(async () => {
  requests.length = 0;
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-pushed-')));
  main = path.join(root, 'main') as AbsolutePath;
  state = path.join(root, 'state') as AbsolutePath;
  log = path.join(root, 'ran-in.log');
  mkdirSync(path.join(main, 'packages', 'ws'), { recursive: true });
  mkdirSync(path.join(main, 'node_modules', 'dep'), { recursive: true });
  await git('init', '--quiet', '--initial-branch=main');
  write('node_modules/dep/index.js', 'export {};\n');
  symlinkSync('../packages/ws', path.join(main, 'node_modules', 'ws'));
  write('packages/ws/package.json', '{"name":"ws"}\n');
  write('.gitignore', 'node_modules/\n');
  write('package.json', '{}\n');
  await guardWith(GUARD);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify push from the pre-push hook', () => {
    it('verifies the pushed commit in a temporary worktree when the tree holds unrelated broken work', async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      write('broken.txt', 'uncommitted\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(ranIn()).toEqual([expect.stringContaining(worktrees())]);
    });

    it('asks the pool at push priority for every step of a pre-push run', async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(requests.length).toBeGreaterThan(0);
      expect(new Set(requests.map((request) => (request.kind === 'cpu' ? request.priority : 'exclusive')))).toEqual(
        new Set(['push']),
      );
    });

    it('verifies the pushed commit in a temporary worktree even when the clean checkout sits at it', async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(ranIn()).toEqual([expect.stringContaining(worktrees())]);
    });

    it('removes the worktree afterwards and leaves the checkout node_modules whole', async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      write('broken.txt', 'uncommitted\n');
      // ACT
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(leftovers()).toEqual([]);
      expect(await git('worktree', 'list', '--porcelain')).not.toContain('verify-worktrees');
      expect(readFileSync(path.join(main, 'node_modules', 'dep', 'index.js'), 'utf8')).toBe('export {};\n');
      expect(readFileSync(path.join(main, 'node_modules', 'ws', 'package.json'), 'utf8')).toBe('{"name":"ws"}\n');
    });

    it('verifies each distinct commit of a push of several refs', async () => {
      // ARRANGE
      const first = await git('rev-parse', 'HEAD');
      write('notes.txt', 'second\n');
      const second = await commitAll('second');
      write('broken.txt', 'uncommitted\n');
      // ACT
      const hook = await verifyPush(
        ['push', '--from-hook'],
        line(first, 'refs/heads/a') + line(second, 'refs/heads/b') + line(second, 'refs/heads/c'),
      );
      // ASSERT
      expect(hook.code).toBe(0);
      expect(ranIn()).toHaveLength(2);
    });

    it('stamps the commit a hook run passed, so the next push of it skips the plan', async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      write('broken.txt', 'uncommitted\n');
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ACT
      const again = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(again.code).toBe(0);
      expect(again.out).toContain(`skipped, ${head.slice(0, 12)} already passed`);
      expect(ranIn()).toHaveLength(1);
    });

    it('verifies the commit an annotated tag points at', async () => {
      // ARRANGE
      write('broken.txt', 'committed\n');
      const broken = await commitAll('broken');
      await git('tag', '-a', 'v1', '-m', 'v1', broken);
      const tag = await git('rev-parse', 'refs/tags/v1');
      await git('checkout', '--quiet', 'HEAD~1');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(tag, 'refs/tags/v1'));
      // ASSERT
      expect(hook.code).toBe(1);
      expect(ranIn()).toHaveLength(1);
    });
  });
});

describe('failure cases', () => {
  describe('verify push from the pre-push hook', () => {
    it('fails a pushed commit that is not HEAD, though HEAD and the tree are fine', async () => {
      // ARRANGE
      await git('checkout', '--quiet', '-b', 'other');
      write('broken.txt', 'committed\n');
      const other = await commitAll('broken');
      await git('checkout', '--quiet', 'main');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(other, 'refs/heads/other'));
      // ASSERT
      expect(hook.code).toBe(1);
      expect(leftovers()).toEqual([]);
    });

    it('fails a push of several refs when one of its commits fails', async () => {
      // ARRANGE
      const first = await git('rev-parse', 'HEAD');
      write('broken.txt', 'committed\n');
      const broken = await commitAll('broken');
      await git('checkout', '--quiet', first);
      // ACT
      const hook = await verifyPush(
        ['push', '--from-hook'],
        line(first, 'refs/heads/a') + line(broken, 'refs/heads/b'),
      );
      // ASSERT
      expect(hook.code).toBe(1);
    });

    it('fails a broken pushed commit though the checkout changes under the run', async () => {
      // ARRANGE
      await guardWith(`rm -f ${path.join(main, 'broken.txt')}; ${GUARD}`);
      write('broken.txt', 'committed\n');
      const broken = await commitAll('broken');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(broken, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(1);
    });

    it('fails closed, running nothing, when the pushed commit has another lockfile than the checkout', async () => {
      // ARRANGE
      write('package-lock.json', '{"lockfileVersion":3}\n');
      const locked = await commitAll('lock');
      write('package-lock.json', '{"lockfileVersion":3,"changed":true}\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(locked, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(1);
      expect(hook.out).toContain('package-lock.json');
      expect(hook.out).toContain('npm ci');
      expect(hook.out).toContain('hancrafted verify push');
      expect(ranIn()).toEqual([]);
    });

    it('still tests the working tree for a manual run, which pushes nothing yet', async () => {
      // ARRANGE
      write('broken.txt', 'uncommitted\n');
      // ACT
      const manual = await verifyPush(['push']);
      // ASSERT
      expect(manual.code).toBe(1);
      expect(ranIn()).toEqual([realpathSync(main)]);
    });
  });
});

describe('edge cases', () => {
  describe('verify push from the pre-push hook', () => {
    it('lets a lockfile change through when a manual run already stamped that commit', async () => {
      // ARRANGE
      write('package-lock.json', '{"lockfileVersion":3}\n');
      const locked = await commitAll('lock');
      await verifyPush(['push']);
      write('package-lock.json', '{"lockfileVersion":3,"changed":true}\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(locked, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(hook.out).toContain(`skipped, ${locked.slice(0, 12)} already passed`);
    });

    it('verifies nothing when git sends no ref, even on a broken tree', async () => {
      // ARRANGE
      write('broken.txt', 'uncommitted\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], '');
      // ASSERT
      expect(hook.code).toBe(0);
      expect(ranIn()).toEqual([]);
    });

    it('verifies nothing for a push that only deletes a ref', async () => {
      // ARRANGE
      write('broken.txt', 'uncommitted\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], `(delete) ${NOBODY} refs/heads/gone ${'1'.repeat(40)}\n`);
      // ASSERT
      expect(hook.code).toBe(0);
      expect(hook.out).toContain('nothing to verify');
    });

    it('skips a tag of a tree, which names no commit', async () => {
      // ARRANGE
      write('broken.txt', 'uncommitted\n');
      const tree = await git('rev-parse', 'HEAD^{tree}');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(tree, 'refs/tags/tree'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(hook.out).toContain('no commit');
      expect(ranIn()).toEqual([]);
    });

    it('runs a workspace bin from the pushed commit, not from the checkout', async () => {
      // ARRANGE
      write('packages/ws/bin.sh', '#!/bin/sh\necho committed\n');
      chmodSync(path.join(main, 'packages', 'ws', 'bin.sh'), 0o755);
      mkdirSync(path.join(main, 'node_modules', '.bin'));
      symlinkSync('../ws/bin.sh', path.join(main, 'node_modules', '.bin', 'wsbin'));
      const head = await guardWith('test "$(wsbin)" = committed');
      write('packages/ws/bin.sh', '#!/bin/sh\necho working\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
    });

    it('keeps what a step writes under node_modules inside the worktree', async () => {
      // ARRANGE
      mkdirSync(path.join(main, 'node_modules', '.bin'));
      mkdirSync(path.join(main, 'node_modules', '.cache'));
      mkdirSync(path.join(main, 'packages', 'ws', 'node_modules', 'inner'), { recursive: true });
      write('packages/ws/node_modules/inner/index.js', 'export {};\n');
      const writes = [
        'test -e packages/ws/node_modules/inner/index.js',
        'mkdir -p node_modules/.cache packages/ws/node_modules/.vite',
        'touch node_modules/.cache/x node_modules/.bin/new packages/ws/node_modules/.vite/x',
      ].join(' && ');
      const head = await guardWith(writes);
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(readdirSync(path.join(main, 'node_modules', '.bin'))).toEqual([]);
      expect(readdirSync(path.join(main, 'node_modules', '.cache'))).toEqual([]);
      expect(readdirSync(path.join(main, 'packages', 'ws', 'node_modules'))).toEqual(['inner']);
    });

    it('removes a worktree an aborted run left behind once its process is gone', async () => {
      // ARRANGE
      const dead = spawnSync(process.execPath, ['-e', '']).pid;
      const abandoned = path.join(worktrees(), `${dead}-abcdef012345`);
      mkdirSync(path.join(abandoned, 'node_modules'), { recursive: true });
      writeFileSync(`${abandoned}.owner.json`, `${JSON.stringify({ pid: dead, start: 'gone' })}\n`);
      symlinkSync(path.join(main, 'node_modules', 'dep'), path.join(abandoned, 'node_modules', 'dep'));
      const head = await git('rev-parse', 'HEAD');
      // ACT
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(leftovers()).toEqual([]);
      expect(readFileSync(path.join(main, 'node_modules', 'dep', 'index.js'), 'utf8')).toBe('export {};\n');
    });

    it('removes a leftover worktree whose pid now belongs to another process', async () => {
      // ARRANGE
      const reused = path.join(worktrees(), `${process.pid}-abcdef012345`);
      mkdirSync(reused, { recursive: true });
      writeFileSync(
        `${reused}.owner.json`,
        `${JSON.stringify({ pid: process.pid, startUtc: 'an earlier process' })}\n`,
      );
      const head = await git('rev-parse', 'HEAD');
      // ACT
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(leftovers()).toEqual([]);
    });

    it('keeps a worktree whose owner still runs', async () => {
      // ARRANGE
      const live = path.join(worktrees(), `${process.pid}-abcdef012345`);
      mkdirSync(live, { recursive: true });
      const startUtc = nodePorts().proc.startTime(process.pid, 'UTC');
      writeFileSync(`${live}.owner.json`, `${JSON.stringify({ pid: process.pid, startUtc })}\n`);
      const head = await git('rev-parse', 'HEAD');
      // ACT
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(leftovers().sort()).toEqual([`${process.pid}-abcdef012345`, `${process.pid}-abcdef012345.owner.json`]);
    });
  });
});
