import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { budgetReport, overBudget, parseVitestReport, scaledBudget } from './budget.pure.ts';

const root = path.resolve('project');

const report = {
  testResults: [
    {
      name: path.join(root, 'src', 'a.test.ts'),
      assertionResults: [
        { fullName: 'a fast one', duration: 20 },
        { fullName: 'a slow one', duration: 3_500 },
        { fullName: 'no timing', duration: null },
      ],
    },
    { name: path.join(root, 'src', 'b.test.ts'), assertionResults: [{ fullName: 'slowest', duration: 9_000 }] },
  ],
};

describe('success cases', () => {
  describe('overBudget', () => {
    it('returns the tests over the budget, slowest first, with root-relative slash paths', () => {
      // ARRANGE
      // ACT
      const actual = overBudget(report, 3_000, root);
      // ASSERT
      expect(actual).toEqual([
        { file: 'src/b.test.ts', test: 'slowest', milliseconds: 9_000 },
        { file: 'src/a.test.ts', test: 'a slow one', milliseconds: 3_500 },
      ]);
    });
  });

  describe('budgetReport', () => {
    it('names the budget, the count and every slow test', () => {
      // ARRANGE
      // ACT
      const lines = budgetReport(overBudget(report, 3_000, root), 3_000, 1);
      // ASSERT
      expect(lines[0]).toContain('2 fast tests ran past the 3 s budget');
      expect(lines[1]).toContain('9.0 s  src/b.test.ts > slowest');
    });

    it('says how far the load stretched the budget', () => {
      // ARRANGE
      const over = overBudget(report, 4_000, root);
      // ACT
      const lines = budgetReport(over, 4_000, 2);
      // ASSERT
      expect(lines[0]).toContain('ran past the 4 s budget (stretched by 2 for load)');
    });
  });

  describe('scaledBudget', () => {
    it('stretches the budget by the timeout scale of the lease', () => {
      // ARRANGE
      const scales = [1, 3, 2.5];
      // ACT
      const actual = scales.map((scale) => scaledBudget(3_000, scale));
      // ASSERT
      expect(actual).toEqual([3_000, 9_000, 7_500]);
    });
  });
});

describe('edge cases', () => {
  describe('parseVitestReport', () => {
    it('reads a vitest report, with a missing or null duration', () => {
      // ARRANGE
      const text = JSON.stringify(report);
      // ACT
      const actual = parseVitestReport(text);
      // ASSERT
      expect(actual).toEqual(report);
    });
  });

  describe('budgetReport', () => {
    it('is empty when nothing ran over', () => {
      // ARRANGE
      // ACT
      const actual = budgetReport([], 3_000, 1);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('parseVitestReport', () => {
    it('reads anything that is not shaped like a vitest report as no report', () => {
      // ARRANGE
      const texts = [
        'not json',
        'null',
        '[]',
        '{"testResults":"none"}',
        '{"testResults":[1]}',
        '{"testResults":[{"name":3,"assertionResults":[]}]}',
        '{"testResults":[{"name":"a"}]}',
        '{"testResults":[{"name":"a","assertionResults":[null]}]}',
        '{"testResults":[{"name":"a","assertionResults":[{"fullName":5}]}]}',
        '{"testResults":[{"name":"a","assertionResults":[{"fullName":"x","duration":"fast"}]}]}',
      ];
      // ACT
      const actual = texts.map(parseVitestReport);
      // ASSERT
      expect(actual).toEqual(texts.map(() => undefined));
    });
  });

  describe('overBudget', () => {
    it('does not report a test exactly at the budget', () => {
      // ARRANGE
      // ACT
      const actual = overBudget(report, 3_500, root).map((test) => test.test);
      // ASSERT
      expect(actual).toEqual(['slowest']);
    });
  });
});
