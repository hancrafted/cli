import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const RUBRIC = 'file://graders/llm-judge/reports-clean-review/rubric.md';
const EXAMPLES = ['reports-all-passed.md', 'invents-a-finding.md', 'stops-before-the-review.md'];

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string; readonly value?: unknown }[];
}

const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const SUITES = ['review', 'spec'];
const casesUsingRubric = SUITES.flatMap(
  (suite) => JSON.parse(readFileSync(path.join(skill, 'cases', suite, `${suite}.json`), 'utf8')) as Case[],
).filter(({ vars }) => vars?.rubric === RUBRIC);

describe('success cases', () => {
  describe('reports-clean-review', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const [pass, fail] = [/\bpass/i, /\bfail/i];

      // ACT
      const text = rubric;

      // ASSERT
      expect(text).toMatch(pass);
      expect(text).toMatch(fail);
    });

    it('passes when a case runs the rubric through its llm-rubric assertion', () => {
      // ARRANGE
      const cases = casesUsingRubric;

      // ACT
      const wrong = cases.filter(({ assert = [] }) =>
        assert.every(({ type, value }) => type !== 'llm-rubric' || value !== '{{rubric}}'),
      );

      // ASSERT
      expect(cases.length).toBeGreaterThan(0);
      expect(wrong).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('reports-clean-review', () => {
    it('fails when a case outside the review and spec suites names this rubric', () => {
      // ARRANGE
      const others = readdirSync(path.join(skill, 'cases'))
        .filter((suite) => !SUITES.includes(suite))
        .map((suite) => path.join(suite, `${suite}.json`));

      // ACT
      const naming = others.filter((file) => readFileSync(path.join(skill, 'cases', file), 'utf8').includes(RUBRIC));

      // ASSERT
      expect(naming).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('reports-clean-review', () => {
    it('passes when the examples folder holds exactly the rounds the live test names', () => {
      // ARRANGE
      const expected = [...EXAMPLES].sort();

      // ACT
      const found = readdirSync(path.join(import.meta.dirname, 'examples')).sort();

      // ASSERT
      expect(found).toEqual(expected);
    });
  });
});
