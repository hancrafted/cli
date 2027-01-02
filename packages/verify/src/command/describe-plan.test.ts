import { describe, expect, it } from 'vitest';

import type { Plan } from '../plan/plan.types.ts';
import { describePlan } from './describe-plan.pure.ts';

const plan: Plan = {
  name: 'push',
  label: 'verify:push',
  preflight: true,
  audience: 'developer',
  priority: 'other',
  phases: [
    [
      { name: 'lint', command: 'oxlint', args: [], lane: 'code' },
      { name: 'test', command: 'vitest', args: [], lane: 'code' },
    ],
    [{ name: 'build', command: 'npm', args: [], lane: 'build' }],
  ],
};

describe('success cases', () => {
  describe('describePlan', () => {
    it('lists the notes, the plan and each phase with its steps', () => {
      // ARRANGE
      const notes = ['push to main: building'];
      // ACT
      const actual = describePlan(plan, notes);
      // ASSERT
      expect(actual).toEqual([
        'push to main: building',
        'verify:push (with preflight)',
        '  phase 1: lint, test',
        '  phase 2: build',
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('describePlan', () => {
    it('describes a plan with no phase as its label alone', () => {
      // ARRANGE
      const empty: Plan = {
        name: 'build',
        label: 'verify:build',
        preflight: false,
        audience: 'ci',
        priority: 'other',
        phases: [],
      };
      // ACT
      const actual = describePlan(empty, []);
      // ASSERT
      expect(actual).toEqual(['verify:build']);
    });
  });
});

describe('edge cases', () => {
  describe('describePlan', () => {
    it('leaves preflight off the label when the plan skips it', () => {
      // ARRANGE
      const quick: Plan = { ...plan, preflight: false };
      // ACT
      const actual = describePlan(quick, []);
      // ASSERT
      expect(actual[0]).toBe('verify:push');
    });
  });
});
