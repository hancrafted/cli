import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { compose } from './compose.impure.ts';

const cwd = '/project' as AbsolutePath;
const files = { '/project/package.json': '{}', '/project/node_modules/.bin/vitest': '#!/bin/sh' };
const SLOTS_FOLDER = '/state/slots' as AbsolutePath;

const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };

async function runUnit(seed: MemorySeed = {}) {
  const ports = memoryPorts({ files, cores: 8, directories: ['/project/node_modules'], ...seed });
  const verify = compose(ports, cwd).find((command) => command.name === 'verify');
  await verify?.run(['unit'], io, cwd);
  const vitest = ports.ran().find((request) => request.command === 'vitest');
  return {
    workers: vitest?.args.find((arg) => arg.startsWith('--maxWorkers=')),
    inherited: vitest?.environment.HANCRAFTED_LEASE,
    touchedSlots: ports.fs.kindOf(SLOTS_FOLDER, false) !== undefined,
  };
}

describe('success cases', () => {
  describe('compose', () => {
    it('lists every command the kernel names, in one registered command each', () => {
      // ARRANGE
      const expected = ['markdown', 'init', 'update', 'eval', 'adr', 'verify'];
      // ACT
      const actual = compose(memoryPorts(), cwd).map((command) => command.name);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('wires verify to the machine pool when HANCRAFTED_SLOTS is on, which grants a lone test step the test maximum of the shared profile', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_SLOTS: 'on' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=4');
      expect(actual.touchedSlots).toBe(true);
    });

    it('hands the step it runs the lease it runs under', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_SLOTS: 'on' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.inherited).toMatch(/^1000-\d+-\d+-1:4$/);
    });

    it('prints the profile in use with its numbers under the pool status', async () => {
      // ARRANGE
      const variables = { HANCRAFTED_SLOTS: 'on' };
      // ACT
      const actual = await statusOf(variables);
      // ASSERT
      expect(actual).toEqual([
        'slot pool: 0 of 12 cpu slots held, 2 kept free for pushes',
        'holding: nothing',
        'waiting: nobody',
        'slot profile: shared: cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4',
      ]);
    });

    it('takes the capacity and the step sizes of the profile HANCRAFTED_SLOT_PROFILE names', async () => {
      // ARRANGE
      const config = '{"slotProfiles":{"agents":{"testMaximum":6}}}';
      const variables = { HANCRAFTED_SLOTS: 'on', HANCRAFTED_SLOT_PROFILE: 'agents' };
      const seed: MemorySeed = { files: { ...files, '/project/harness.config.json': config }, cores: 16, variables };
      // ACT
      const [status, unit] = [await statusOf(variables, config), await runUnit(seed)];
      // ASSERT
      expect(status[0]).toBe('slot pool: 0 of 15 cpu slots held, 2 kept free for pushes');
      expect(unit.workers).toBe('--maxWorkers=6');
    });

    it('keeps the pushReserve of the profile free from a plan that is no push', async () => {
      // ARRANGE
      const configFor = (pushReserve: number) =>
        `{"slotProfiles":{"shared":{"pushReserve":${pushReserve},"testMaximum":12}}}`;
      const variables = { HANCRAFTED_SLOTS: 'on' };
      const seedFor = (pushReserve: number): MemorySeed => ({
        files: { ...files, '/project/harness.config.json': configFor(pushReserve) },
        cores: 16,
        variables,
      });
      // ACT
      const runs = [await runUnit(seedFor(0)), await runUnit(seedFor(1)), await runUnit(seedFor(5))];
      const capped = await statusOf(variables, configFor(5));
      // ASSERT
      expect(runs.map((run) => run.workers)).toEqual(['--maxWorkers=12', '--maxWorkers=11', '--maxWorkers=10']);
      expect(capped[0]).toBe('slot pool: 0 of 12 cpu slots held, 2 kept free for pushes');
    });

    it('caps the pool at HANCRAFTED_CPU_SLOTS', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_SLOTS: 'on', HANCRAFTED_CPU_SLOTS: '3' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=3');
    });
  });
});

async function statusOf(variables: Record<string, string>, config = '{}') {
  const seeded = { ...files, '/project/harness.config.json': config };
  const ports = memoryPorts({ files: seeded, cores: 16, variables });
  const printed: string[] = [];
  const verify = compose(ports, cwd).find((command) => command.name === 'verify');
  await verify?.run(['verify', '--status'].slice(1), { ...io, out: (text) => printed.push(text) }, cwd);
  return printed.join('').trimEnd().split('\n');
}

async function nestedMutationUnderAFullPool(
  cores: number,
  parentCpu: number,
): Promise<ProcessRequest | 'still waiting'> {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'compose-nested-')));
  const real = nodePorts();
  const now = real.clock.now();
  const leases = join(folder, 'state', 'slots', 'leases');
  mkdirSync(leases, { recursive: true });
  const holder = { repo: folder, worktree: folder, label: 'parent' };
  const parent = {
    id: 'parent-1',
    pid: process.pid,
    owner: holder,
    holding: { kind: 'cpu', cpu: parentCpu },
    grantedAt: now,
    heartbeatAt: now,
  };
  writeFileSync(join(leases, 'parent-1.json'), JSON.stringify(parent));
  const ran: ProcessRequest[] = [];
  const variables = {
    ...real.machine.variables,
    HANCRAFTED_SLOTS: 'on',
    HANCRAFTED_CPU_SLOTS: String(parentCpu),
    HANCRAFTED_LEASE: `parent-1:${parentCpu}`,
  };
  const ports = {
    ...real,
    machine: { ...real.machine, cores, variables, stateDirectory: join(folder, 'state') as AbsolutePath },
    proc: {
      ...real.proc,
      which: () => '/fallow' as AbsolutePath,
      run: async (request: ProcessRequest) => {
        if (request.command !== '/fallow') return real.proc.run(request);
        ran.push(request);
        return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
      },
    },
  };
  const verify = compose(ports, folder as AbsolutePath).find((command) => command.name === 'verify');
  const giveUp = new Promise<'still waiting'>((done) => setTimeout(() => done('still waiting'), 2_000));
  const outcome = await Promise.race([verify?.run(['mutation', '--gate'], io, folder as AbsolutePath), giveUp]);
  rmSync(folder, { recursive: true, force: true });
  return outcome === 'still waiting' ? outcome : (ran[0] ?? 'still waiting');
}

describe('failure cases', () => {
  describe('compose', () => {
    it('runs a nested verify mutation at once though the machine pool is full, capped on 8 cores at the 3 its parent holds, below its own ceiling of 4', async () => {
      // ARRANGE
      const expected = 'parent-1:3';
      // ACT
      const actual = await nestedMutationUnderAFullPool(8, 3);
      // ASSERT
      expect(actual === 'still waiting' ? actual : actual.environment.HANCRAFTED_LEASE).toBe(expected);
    });

    it('gives each command a distinct name', () => {
      // ARRANGE
      const names = compose(memoryPorts(), cwd).map((command) => command.name);
      // ACT
      const actual = new Set(names).size;
      // ASSERT
      expect(actual).toBe(names.length);
    });

    it('still runs and says why on status when the profile is unknown or holds a bad value', async () => {
      // ARRANGE
      const config = '{"slotProfile":"typo","slotProfiles":{"shared":{"testMaximum":0}}}';
      const variables = { HANCRAFTED_SLOTS: 'off' };
      // ACT
      const actual = await statusOf(variables, config);
      // ASSERT
      expect(actual).toEqual([
        'slot pool: off, every request gets its maximum at once',
        'slot profile: shared (not applied while the pool is off): cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4',
        '  slotProfiles.shared.testMaximum ignored: 0 is not a whole number from 1',
        '  slotProfile "typo" is not a slot profile, using shared',
      ]);
    });

    it('runs unbounded and touches no state directory when HANCRAFTED_SLOTS is off', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_SLOTS: 'off', HANCRAFTED_CPU_SLOTS: '3' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=7');
      expect(actual.touchedSlots).toBe(false);
    });

    it('runs unbounded on Windows even when HANCRAFTED_SLOTS is on', async () => {
      // ARRANGE
      const seed: MemorySeed = { platform: 'win32', variables: { HANCRAFTED_SLOTS: 'on' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=7');
      expect(actual.touchedSlots).toBe(false);
    });

    it('runs unbounded under CI', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { CI: '1' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.touchedSlots).toBe(false);
    });

    it('runs unbounded by default, touching no state directory', async () => {
      // ARRANGE
      const seed: MemorySeed = {};
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=7');
      expect(actual.touchedSlots).toBe(false);
    });

    it('wires the machine pool when harness.config.json says slots on, as a word or as true', async () => {
      // ARRANGE
      const configs = ['{"slots":"on"}', '{"slots":true}'];
      // ACT
      const actual = await Promise.all(
        configs.map((config) => runUnit({ files: { ...files, '/project/harness.config.json': config } })),
      );
      // ASSERT
      expect(actual.map((run) => run.touchedSlots)).toEqual([true, true]);
    });

    it('runs unbounded when harness.config.json says slots off', async () => {
      // ARRANGE
      const seed: MemorySeed = { files: { ...files, '/project/harness.config.json': '{"slots":"off"}' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.touchedSlots).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('compose', () => {
    it('builds a fresh pool per composition, so two runs never share a load measurement', () => {
      // ARRANGE
      const ports = memoryPorts({ files, cores: 4 });
      // ACT
      const first = compose(ports, cwd);
      const second = compose(ports, cwd);
      // ASSERT
      expect(first[1]).not.toBe(second[1]);
    });

    it('lets HANCRAFTED_SLOTS on win over a config that says off and over CI', async () => {
      // ARRANGE
      const seed: MemorySeed = {
        files: { ...files, '/project/harness.config.json': '{"slots":"off"}' },
        variables: { HANCRAFTED_SLOTS: 'on', CI: '1' },
      };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.touchedSlots).toBe(true);
    });

    it('runs a nested verify mutation at once under a parent holding all 4 cores, at its own ceiling of 3 below its parent', async () => {
      // ARRANGE
      const expected = 'parent-1:3';
      // ACT
      const actual = await nestedMutationUnderAFullPool(4, 4);
      // ASSERT
      expect(actual === 'still waiting' ? actual : actual.environment.HANCRAFTED_LEASE).toBe(expected);
    });

    it('never touches the pool in a process that inherited a lease, and grants within the parent cpu', async () => {
      // ARRANGE
      const seed: MemorySeed = { variables: { HANCRAFTED_LEASE: 'parent-1:3', HANCRAFTED_SLOTS: 'on' } };
      // ACT
      const actual = await runUnit(seed);
      // ASSERT
      expect(actual.workers).toBe('--maxWorkers=3');
      expect(actual.touchedSlots).toBe(false);
      expect(actual.inherited).toBe('parent-1:3');
    });
  });
});
