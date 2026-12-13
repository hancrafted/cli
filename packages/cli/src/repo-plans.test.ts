import { resolve } from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { compose } from './compose.ts';

const repository = resolve(process.cwd(), '..', '..') as AbsolutePath;

async function phasesOf(plan: string): Promise<string[][]> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: () => undefined, readStdin: async () => '' };
  const verify = compose(nodePorts(), repository).find((command) => command.name === 'verify');
  await verify?.run([plan, '--dry-run'], io, repository);
  return printed
    .join('')
    .split('\n')
    .filter((line) => /^ {2}phase \d+: /.test(line))
    .map((line) => line.replace(/^ {2}phase \d+: /, '').split(', '));
}

const phaseOfStep = (phases: readonly string[][], step: string): number =>
  phases.findIndex((names) => names.includes(step));

describe('success cases', () => {
  describe('the plans of this repository', () => {
    it('push runs the gate steps that sit outside the shared plan: dead code, the binary build and the parity check', async () => {
      // ARRANGE
      const gateSteps = ['fallow-dead-code', 'build-bin', 'parity-markdown'];
      // ACT
      const phases = await phasesOf('push');
      // ASSERT
      expect(gateSteps.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true, true]);
    });

    it('push builds the binary before it compares the binary with markdown-harness', async () => {
      // ARRANGE
      // ACT
      const phases = await phasesOf('push');
      // ASSERT
      expect(phaseOfStep(phases, 'build-bin')).toBeLessThan(phaseOfStep(phases, 'parity-markdown'));
    });

    it('commit checks the format and the lint of the whole tree beside the types and the changed tests', async () => {
      // ARRANGE
      const checks = ['format', 'lint', 'typecheck', 'test'];
      // ACT
      const phases = await phasesOf('commit');
      // ASSERT
      expect(checks.map((step) => phaseOfStep(phases, step) >= 0)).toEqual([true, true, true, true]);
    });
  });
});

describe('failure cases', () => {
  describe('the plans of this repository', () => {
    it.each(['quick', 'commit', 'all', 'push'])('%s runs no step twice', async (plan) => {
      // ARRANGE
      // ACT
      const names = (await phasesOf(plan)).flat();
      // ASSERT
      expect(names.length).toBeGreaterThan(0);
      expect(new Set(names).size).toBe(names.length);
    });
  });
});

describe('edge cases', () => {
  describe('the plans of this repository', () => {
    it('all keeps its dead-code, build and parity steps in their phases', async () => {
      // ARRANGE
      const gateSteps = ['fallow-dead-code', 'build-bin', 'parity-markdown'];
      // ACT
      const phases = await phasesOf('all');
      // ASSERT
      expect(gateSteps.map((step) => phaseOfStep(phases, step))).toEqual([1, 2, 3]);
    });
  });
});
