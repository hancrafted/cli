import { spawnSync } from 'node:child_process';
import {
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
import type { AbsolutePath, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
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

const pool: SlotPool = {
  acquire: async () =>
    ({ id: 'l' as LeaseId, cpu: 1, timeoutScale: 1, environment: {}, release: () => undefined }) satisfies Lease,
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
const ranIn = (): string[] => readFileSync(log, 'utf8').trim().split('\n');
const leftovers = (): string[] => readdirSync(path.join(state, 'verify-worktrees'));

async function commitAll(message: string): Promise<string> {
  await git('add', '.');
  await git('commit', '--quiet', '-m', message);
  return git('rev-parse', 'HEAD');
}

beforeEach(async () => {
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
  const guard = { name: 'guard', command: 'sh', args: ['-c', `pwd -P >> ${log}; ${GUARD}`], plans: ['push'], phase: 1 };
  write('harness.config.json', `${JSON.stringify({ extraVerifySteps: [guard] })}\n`);
  await commitAll('first');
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
      expect(hook.out).toContain(`verify:push ${head.slice(0, 12)}: not the clean checkout`);
      expect(ranIn()).toEqual([expect.stringContaining(path.join(state, 'verify-worktrees'))]);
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
        line(first, 'refs/heads/a') + line(second, 'refs/heads/b'),
      );
      // ASSERT
      expect(hook.code).toBe(0);
      expect(ranIn()).toHaveLength(2);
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
    it('verifies the working tree with a loud warning when the pushed commit changes the lockfile', async () => {
      // ARRANGE
      write('package-lock.json', '{"lockfileVersion":3}\n');
      const locked = await commitAll('lock');
      write('package-lock.json', '{"lockfileVersion":3,"changed":true}\n');
      // ACT
      const hook = await verifyPush(['push', '--from-hook'], line(locked, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe(0);
      expect(hook.out).toContain('changes package-lock.json');
      expect(hook.out).toContain(`${locked.slice(0, 12)} itself is NOT verified`);
      expect(ranIn()).toEqual([realpathSync(main)]);
    });

    it('removes a worktree an aborted run left behind once its process is gone', async () => {
      // ARRANGE
      const dead = spawnSync(process.execPath, ['-e', '']).pid;
      const abandoned = path.join(state, 'verify-worktrees', `${dead}-abcdef012345`);
      mkdirSync(path.join(abandoned, 'node_modules'), { recursive: true });
      symlinkSync(path.join(main, 'node_modules', 'dep'), path.join(abandoned, 'node_modules', 'dep'));
      const head = await git('rev-parse', 'HEAD');
      write('broken.txt', 'uncommitted\n');
      // ACT
      await verifyPush(['push', '--from-hook'], line(head, 'refs/heads/main'));
      // ASSERT
      expect(leftovers()).toEqual([]);
      expect(readFileSync(path.join(main, 'node_modules', 'dep', 'index.js'), 'utf8')).toBe('export {};\n');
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
  });
});
