import { describe, expect, it } from 'vitest';

import type { PlanName, Step } from '../plan/plan.types.ts';
import { PLANS } from '../plan/plans.pure.ts';
import { cpuRequestFor } from './cpu-request.pure.ts';

const tool: Step = { name: 'lint', command: 'oxlint', args: [], lane: 'code' };
const vitest: Step = { ...tool, name: 'test', test: { suite: 'fast' } };

const sizes = { maxToolSlots: 2, minTestSlots: 3, maxTestSlots: 4 };

describe('success cases', () => {
  describe('cpuRequestFor', () => {
    it('asks for the step sizes it is given, for a test step and for any other step', () => {
      // ARRANGE
      const basis = { cores: 16, stepSizes: sizes };
      // ACT
      const actual = [cpuRequestFor(vitest, 'other', basis), cpuRequestFor(tool, 'other', basis)];
      // ASSERT
      expect(actual).toEqual([
        { kind: 'cpu', minimum: 3, maximum: 4, priority: 'other' },
        { kind: 'cpu', minimum: 1, maximum: 2, priority: 'other' },
      ]);
    });

    it('asks a test step for two cores up to all but one', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(vitest, 'other', { cores });
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 2, maximum: 9, priority: 'other' });
    });

    it('asks any other step for one core up to four', () => {
      // ARRANGE
      const cores = 10;
      // ACT
      const actual = cpuRequestFor(tool, 'other', { cores });
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 4, priority: 'other' });
    });
  });
});

describe('failure cases', () => {
  describe('cpuRequestFor', () => {
    it('ranks a request by the plan it serves: push first, commit next, every other plan last', () => {
      // ARRANGE
      const names: PlanName[] = ['push', 'commit', 'all', 'quick', 'nightly'];
      // ACT
      const actual = names.map((name) => cpuRequestFor(tool, PLANS[name].priority, { cores: 10 }));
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
      const actual = [cpuRequestFor(vitest, 'other', { cores }), cpuRequestFor(tool, 'other', { cores })];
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
    it('keeps the given maximum within all cores but one and never below the given minimum, which only the pool may lower', () => {
      // ARRANGE
      const machines = [4, 2].map((cores) => ({ cores, stepSizes: sizes }));
      // ACT
      const actual = machines.flatMap((basis) => [
        cpuRequestFor(vitest, 'other', basis),
        cpuRequestFor(tool, 'other', basis),
      ]);
      // ASSERT
      expect(actual).toEqual([
        { kind: 'cpu', minimum: 3, maximum: 3, priority: 'other' },
        { kind: 'cpu', minimum: 1, maximum: 2, priority: 'other' },
        { kind: 'cpu', minimum: 3, maximum: 3, priority: 'other' },
        { kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' },
      ]);
    });

    it('keeps the minimum at or below the maximum on a two-core machine', () => {
      // ARRANGE
      const cores = 2;
      // ACT
      const actual = cpuRequestFor(vitest, 'other', { cores });
      // ASSERT
      expect(actual).toEqual({ kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' });
    });
  });
});
