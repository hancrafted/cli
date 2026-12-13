import { describe, expect, it } from 'vitest';
import type { Step } from '../plan/plan.types.ts';
import { cpuRequestFor } from './cpu-request.pure.ts';

const tool: Step = { name: 'lint', command: 'oxlint', args: [], lane: 'code' };
const vitest: Step = { ...tool, name: 'test', test: { suite: 'fast' } };
const ALL = 'verify:all';

describe('success cases', () => {
  describe('cpuRequestFor', () => {
    it('asks a test step for two cores up to all but one', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(vitest, cores, ALL);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 2, maximum: 9, priority: 'other' });
    });

    it('asks any other step for one core up to four', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(tool, cores, ALL);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 4, priority: 'other' });
    });
  });
});

describe('failure cases', () => {
  describe('cpuRequestFor', () => {
    it('ranks a request by the plan it serves: push first, commit next, every other plan last', () => {
      // ARRANGE
      const labels = ['verify:push', 'verify:commit', 'verify:all', 'verify:quick', 'something else'];
      // ACT
      const actual = labels.map((label) => cpuRequestFor(tool, 10, label));
      // ASSERT
      expect(actual.map((request) => (request.kind === 'cpu' ? request.priority : undefined))).toEqual([
        'push',
        'commit',
        'other',
        'other',
        'other',
      ]);
    });

    it('never asks for less than one core on a one-core machine', () => {
      // ARRANGE
      const cores = 1;
      // ACT
      const actual = [cpuRequestFor(vitest, cores, ALL), cpuRequestFor(tool, cores, ALL)];
      // ASSERT
      expect(actual).toEqual([
        { kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' },
        { kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' },
      ]);
    });
  });
});

describe('edge cases', () => {
  describe('cpuRequestFor', () => {
    it('keeps the minimum at or below the maximum on a two-core machine', () => {
      // ARRANGE
      const cores = 2;
      // ACT
      const actual = cpuRequestFor(vitest, cores, ALL);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' });
    });
  });
});
