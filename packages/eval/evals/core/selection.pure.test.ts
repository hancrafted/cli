import { describe, expect, it } from 'vitest';
import { planRuns } from './selection.pure.ts';
import type { Case, Suite } from './types.ts';

const caseOf = (id: string): Case => ({ id, phase: 'calibration', source: 'idea: x', checks: [] });
const suites: Suite[] = [
  { id: 'refine/calibration', skill: 'refine', cases: [caseOf('a'), caseOf('b')] },
  { id: 'refine/workflow', skill: 'refine', cases: [caseOf('recommend-off')] },
];

describe('planRuns', () => {
  describe('success cases', () => {
    it('plans every case on every CLI and ref when nothing is filtered', () => {
      // ARRANGE
      const selection = { suites: [], cases: [], clis: ['claude', 'copilot'] } as const;

      // ACT
      const plan = planRuns(suites, selection, ['r1', 'r2']);

      // ASSERT
      expect(plan).toHaveLength(3 * 2 * 2);
    });

    it('keeps only the named case', () => {
      // ARRANGE
      const selection = { suites: [], cases: ['b'], clis: ['claude'] } as const;

      // ACT
      const plan = planRuns(suites, selection, ['r1']);

      // ASSERT
      expect(plan.map(({ testCase }) => testCase.id)).toEqual(['b']);
    });

    it('keeps only the named CLI', () => {
      // ARRANGE
      const selection = { suites: [], cases: ['a'], clis: ['copilot'] } as const;

      // ACT
      const plan = planRuns(suites, selection, ['r1']);

      // ASSERT
      expect(plan.map(({ cli }) => cli)).toEqual(['copilot']);
    });

    it('matches a suite by its short name', () => {
      // ARRANGE
      const selection = { suites: ['workflow'], cases: [], clis: ['claude'] } as const;

      // ACT
      const plan = planRuns(suites, selection, ['r1']);

      // ASSERT
      expect(plan.map(({ testCase }) => testCase.id)).toEqual(['recommend-off']);
    });
  });

  describe('failure cases', () => {
    it('throws for a case no suite has and lists what exists', () => {
      // ARRANGE
      const selection = { suites: [], cases: ['zzz'], clis: ['claude'] } as const;

      // ACT
      const attempt = () => planRuns(suites, selection, ['r1']);

      // ASSERT
      expect(attempt).toThrow(/zzz.*a, b, recommend-off/);
    });

    it('throws for a suite that does not exist', () => {
      // ARRANGE
      const selection = { suites: ['nope'], cases: [], clis: ['claude'] } as const;

      // ACT
      const attempt = () => planRuns(suites, selection, ['r1']);

      // ASSERT
      expect(attempt).toThrow(/nope/);
    });
  });

  describe('edge cases', () => {
    it('plans nothing without a ref, so a compare of zero refs runs nothing', () => {
      // ARRANGE
      const selection = { suites: [], cases: [], clis: ['claude'] } as const;

      // ACT
      const plan = planRuns(suites, selection, []);

      // ASSERT
      expect(plan).toEqual([]);
    });

    it('names a case by suite and id when two suites share the id', () => {
      // ARRANGE
      const twins: Suite[] = [
        { id: 'refine/one', skill: 'refine', cases: [caseOf('a')] },
        { id: 'refine/two', skill: 'refine', cases: [caseOf('a')] },
      ];
      const selection = { suites: [], cases: ['two:a'], clis: ['claude'] } as const;

      // ACT
      const plan = planRuns(twins, selection, ['r1']);

      // ASSERT
      expect(plan.map(({ suite }) => suite.id)).toEqual(['refine/two']);
    });
  });
});

describe('planRuns with a case that names its CLIs', () => {
  describe('edge cases', () => {
    const claudeOnly: Case = { ...caseOf('only-claude'), clis: ['claude'] };
    const both: Suite[] = [{ id: 'refine/x', skill: 'refine', cases: [claudeOnly, caseOf('any')] }];

    it('plans a case only on the CLIs it names', () => {
      // ARRANGE
      const selection = { suites: [], cases: [], clis: ['claude', 'copilot'] } as const;

      // ACT
      const plan = planRuns(both, selection, ['r1']);

      // ASSERT
      expect(plan.map(({ testCase, cli }) => `${testCase.id}:${cli}`)).toEqual([
        'only-claude:claude',
        'any:claude',
        'any:copilot',
      ]);
    });
  });
});
