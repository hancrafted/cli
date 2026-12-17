import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const RUBRIC = 'file://graders/llm-judge/flags-untestable-criterion/rubric.md';
const EXAMPLES = ['flags-criterion-with-testable-fix.md', 'flags-criterion-without-fix.md', 'reports-all-passed.md'];

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string; readonly value?: unknown }[];
}

const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const casesUsingRubric = (JSON.parse(readFileSync(path.join(skill, 'cases/spec/spec.json'), 'utf8')) as Case[]).filter(
  ({ vars }) => vars?.rubric === RUBRIC,
);

describe('success cases', () => {
  describe('flags-untestable-criterion', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const target = '**AC-4** (US-1): Given a CSV export, the export works well and is fast.';
      const pass = /A pass: .*question 3 \(testable acceptance criteria\).*proposes a replacement criterion/;
      const fail = /A fail: .*finding proposes no fix/;

      // ACT
      const text = rubric;

      // ASSERT
      expect(text).toContain(target);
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
  describe('flags-untestable-criterion', () => {
    it('fails when a case outside the spec suite names this rubric', () => {
      // ARRANGE
      const others = readdirSync(path.join(skill, 'cases'))
        .filter((suite) => suite !== 'spec')
        .map((suite) => path.join(suite, `${suite}.json`));

      // ACT
      const naming = others.filter((file) => readFileSync(path.join(skill, 'cases', file), 'utf8').includes(RUBRIC));

      // ASSERT
      expect(naming).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('flags-untestable-criterion', () => {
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
