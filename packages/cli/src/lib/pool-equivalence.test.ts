import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { compose } from './compose.impure.ts';
import { verifySettingsAt } from './verify-settings-at.testing.ts';

const cwd = '/project' as AbsolutePath;
const SCRIPTS = { lint: 'x', 'format:check': 'x', knip: 'x', boundaries: 'x', 'check:docs': 'x' };
const files = {
  '/project/package.json': JSON.stringify({ scripts: SCRIPTS }),
  '/project/vitest.slow.config.ts': 'export default {};',
  '/project/node_modules/.bin/vitest': '#!/bin/sh',
  '/project/node_modules/.bin/archgate': '#!/bin/sh',
  '/project/node_modules/.bin/tsc': '#!/bin/sh',
  '/config/hancrafted.config.yaml':
    'slots: { profiles: { roomy: { cpuPercent: 100, maxToolSlots: 64, maxTestSlots: 64 } } }',
};
const DEMAND = 64;

function answer(request: ProcessRequest): ProcessResult {
  if (request.command === 'git') return { code: 1, stdout: '', stderr: '', milliseconds: 0 };
  const failing = request.args.includes('lint');
  return { code: failing ? 1 : 0, stdout: `${request.command} output\n`, stderr: '', milliseconds: 0 };
}

async function run(argv: string[], variables: Record<string, string>) {
  const seed: MemorySeed = { files, cores: 8, directories: ['/project/node_modules'], respond: answer, variables };
  const ports = memoryPorts(seed);
  const transcript: string[] = [];
  const io: Io = {
    out: (text) => transcript.push(text),
    err: (text) => transcript.push(text),
    readStdin: async () => '',
  };
  const verify = compose(ports, cwd, await verifySettingsAt(ports, cwd)).find((command) => command.name === 'verify');
  const code = await verify?.run(argv, io, placeAt(cwd));
  const steps = ports.ran().map(({ command, args, cwd: where }) => ({ command, args, cwd: where }));
  return {
    code,
    transcript: transcript.sort(),
    steps: steps.sort((a, b) => a.args.join().localeCompare(b.args.join())),
  };
}

const unbounded = { HANCRAFTED_SLOTS: 'off' };
const roomy = { HANCRAFTED_SLOTS: 'on', HANCRAFTED_SLOT_PROFILE: 'roomy' };
const pooled = { ...roomy, HANCRAFTED_CPU_SLOTS: String(DEMAND) };

describe('success cases', () => {
  describe('verify with the pool off and on', () => {
    it('runs a test plan to identical step results, workers included, and passes no test timeout', async () => {
      // ARRANGE
      const argv = ['unit'];
      // ACT
      const [off, on] = [await run(argv, unbounded), await run(argv, pooled)];
      // ASSERT
      expect(on).toEqual(off);
      const args = on.steps.flatMap((step) => step.args);
      expect(args).toEqual(expect.arrayContaining(['--maxWorkers=7']));
      expect(args.filter((arg) => arg.startsWith('--testTimeout'))).toEqual([]);
    });

    it('runs two concurrent test steps to identical step results when the pool holds both', async () => {
      // ARRANGE
      const argv = ['nightly'];
      // ACT
      const [off, on] = [await run(argv, unbounded), await run(argv, pooled)];
      // ASSERT
      expect(on).toEqual(off);
      expect(on.steps.filter((step) => step.command === 'vitest')).toHaveLength(2);
    });
  });
});

describe('failure cases', () => {
  describe('verify with the pool off and on', () => {
    it('reports a failing step and the exit code identically', async () => {
      // ARRANGE
      const argv = ['static'];
      // ACT
      const [off, on] = [await run(argv, unbounded), await run(argv, pooled)];
      // ASSERT
      expect(on).toEqual(off);
      expect(on.code).toBe('answeredNo');
    });
  });
});

describe('edge cases', () => {
  describe('verify with the pool off and on', () => {
    it('gives a lone test step the same workers however small the pool is, as long as it holds the request and the push reserve', async () => {
      // ARRANGE
      const nineSlots = { ...roomy, HANCRAFTED_CPU_SLOTS: '9' };
      // ACT
      const [off, on] = [await run(['unit'], unbounded), await run(['unit'], nineSlots)];
      // ASSERT
      expect(on).toEqual(off);
    });
  });
});
