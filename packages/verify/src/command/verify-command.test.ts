import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Command, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createVerifyCommand } from '../index.ts';

const cwd = '/project' as AbsolutePath;

const pool: SlotPool = {
  acquire: async () =>
    ({ id: 'l' as LeaseId, cpu: 2, timeoutScale: 1, environment: {}, release: () => undefined }) satisfies Lease,
  snapshot: () => ({ bounded: true, capacity: 4, holders: [], waiting: [] }),
};

const healthy = {
  '/project/package.json': '{"scripts":{"build":"x"}}',
  '/project/node_modules/.bin/archgate': '#!/bin/sh',
};

function setup(seed: MemorySeed = {}) {
  const ports = memoryPorts({ files: healthy, directories: ['/project/node_modules'], cores: 4, ...seed });
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = { out: (text) => out.push(text), err: (text) => err.push(text), readStdin: async () => '' };
  const command: Command = createVerifyCommand({ ...ports, slots: pool });
  return { ports, out, err, run: (argv: string[]) => command.run(argv, io, cwd) };
}

const steps = (ports: ReturnType<typeof memoryPorts>) =>
  ports
    .ran()
    .filter((request) => request.command !== 'git')
    .map((request) => request.command);

describe('success cases', () => {
  describe('verify command', () => {
    it('describes the plan and runs nothing with --dry-run', async () => {
      // ARRANGE
      const { ports, out, run } = setup();
      // ACT
      const code = await run(['verify', '--dry-run']);
      // ASSERT
      expect(code).toBe(0);
      expect(out.join('')).toContain('verify (with preflight)\n  phase 1: archgate, docs, format\n');
      expect(steps(ports)).toEqual([]);
    });

    it('prints the pool snapshot with --status and runs nothing', async () => {
      // ARRANGE
      const { ports, out, run } = setup();
      // ACT
      const code = await run(['--status']);
      // ASSERT
      expect(code).toBe(0);
      expect(out.join('')).toBe('slot pool: 0 of 4 cpu slots held\nholding: nothing\nwaiting: nobody\n');
      expect(ports.ran()).toEqual([]);
    });

    it('runs the plan after a healthy preflight and exits 0 when every step passes', async () => {
      // ARRANGE
      const { ports, out, run } = setup();
      // ACT
      const code = await run(['verify']);
      // ASSERT
      expect(code).toBe(0);
      expect(steps(ports)).toEqual(['archgate']);
      expect(out.join('')).toContain('✔ preflight: node_modules, hooks and links are healthy');
      expect(out.at(-1)).toBe('✔ verify: PASS\n');
    });
  });
});

describe('failure cases', () => {
  describe('verify command', () => {
    it('exits 2 with the usage for an unknown plan', async () => {
      // ARRANGE
      const { err, run } = setup();
      // ACT
      const code = await run(['deploy']);
      // ASSERT
      expect(code).toBe(2);
      expect(err.join('')).toContain(
        'usage: hancrafted verify <quick|commit|verify|push|static|unit|nightly|build|mutation>',
      );
    });

    it('exits 1 before any step when preflight finds a broken checkout', async () => {
      // ARRANGE
      const { ports, err, run } = setup({ directories: [], files: { '/project/package.json': '{}' } });
      // ACT
      const code = await run(['verify']);
      // ASSERT
      expect(code).toBe(1);
      expect(err.join('')).toContain('preflight [node-modules-missing]');
      expect(steps(ports)).toEqual([]);
    });

    it('exits 1 when a step fails', async () => {
      // ARRANGE
      const respond: MemorySeed['respond'] = (request) => ({
        code: request.command === 'git' ? 1 : 2,
        stdout: '',
        stderr: '',
        milliseconds: 0,
      });
      const { run } = setup({ respond });
      // ACT
      const code = await run(['verify']);
      // ASSERT
      expect(code).toBe(1);
    });

    it('reports a malformed config as a failed verify instead of throwing', async () => {
      // ARRANGE
      const files = { ...healthy, '/project/harness.config.json': '{"extraVerifySteps":"no"}' };
      const { err, run } = setup({ files });
      // ACT
      const code = await run(['verify']);
      // ASSERT
      expect(code).toBe(1);
      expect(err.join('')).toContain('✖ verify verify: harness.config.json: extraVerifySteps must be a list');
    });
  });
});

describe('edge cases', () => {
  describe('verify command', () => {
    it('reads the refs git feeds a pre-push hook from stdin', async () => {
      // ARRANGE
      const files = { ...healthy, '/project/harness.config.json': '{"buildScript":"build"}' };
      const { ports, out } = setup({ files });
      const io: Io = {
        out: (text) => out.push(text),
        err: () => undefined,
        readStdin: async () => 'refs/heads/main a refs/heads/main b\n',
      };
      const command = createVerifyCommand({ ...ports, slots: pool });
      // ACT
      await command.run(['push', '--dry-run'], io, cwd);
      // ASSERT
      expect(out.join('')).toContain('push to main');
    });

    it('runs the extra steps the repository config names, in the phase it names', async () => {
      // ARRANGE
      const extra = [{ name: 'spell', command: 'cspell', args: ['.'], plans: ['verify'], phase: 3 }];
      const files = { ...healthy, '/project/harness.config.json': JSON.stringify({ extraVerifySteps: extra }) };
      const { ports, run } = setup({ files });
      // ACT
      await run(['verify']);
      // ASSERT
      expect(steps(ports)).toEqual(['archgate', 'cspell']);
    });
  });
});
