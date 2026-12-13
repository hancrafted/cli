import { describe, expect, it } from 'vitest';
import type { Step } from '../plan/plan.types.ts';
import { cpuRequestFor } from './cpu-request.pure.ts';

const tool: Step = { name: 'lint', command: 'oxlint', args: [], lane: 'code' };
const vitest: Step = { ...tool, name: 'test', test: { suite: 'fast' } };

describe('success cases', () => {
  describe('cpuRequestFor', () => {
    it('asks a test step for two cores up to all but one', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(vitest, cores);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 2, maximum: 9 });
    });

    it('asks any other step for one core up to four', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(tool, cores);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 4 });
    });
  });
});

describe('failure cases', () => {
  describe('cpuRequestFor', () => {
    it('never asks for less than one core on a one-core machine', () => {
      // ARRANGE
      const cores = 1;
      // ACT
      const actual = [cpuRequestFor(vitest, cores), cpuRequestFor(tool, cores)];
      // ASSERT
      expect(actual).toEqual([
        { kind: 'cpu', minimum: 1, maximum: 1 },
        { kind: 'cpu', minimum: 1, maximum: 1 },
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
      const actual = cpuRequestFor(vitest, cores);
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 1 });
    });
  });
});
