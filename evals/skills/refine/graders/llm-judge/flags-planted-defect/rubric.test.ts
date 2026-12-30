import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const RUBRIC = 'file://graders/llm-judge/flags-planted-defect/rubric.md';
const RUBRIC_WITH_FINDING = '{{rubric}}\n\nThe finding it needs: {{finding}}';
const WORDINGS = ['first-wording', 'misses-the-defect', 'second-wording'];

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars?: { readonly rubric?: string; readonly finding?: string };
  readonly assert?: readonly {
    readonly type: string;
    readonly value?: unknown;
  }[];
  readonly metadata: { readonly id: string };
}

const casesOf = (suite: string): Case[] =>
  JSON.parse(readFileSync(path.join(skill, 'cases', suite, `${suite}.json`), 'utf8')) as Case[];
const usesRubric = ({ vars }: Case): boolean => vars?.rubric === RUBRIC;
const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');

describe('success cases', () => {
  describe('flags-planted-defect', () => {
    it('passes when the rubric names its target and what a pass and a fail look like', () => {
      // ARRANGE
      const stated = [/One defect was planted/, /\bA pass: a finding/, /\bA fail: /, /"The finding it needs"/];

      // ACT
      const missing = stated.filter((pattern) => !pattern.test(rubric));

      // ASSERT
      expect(missing).toEqual([]);
    });

    it('passes when each case hands its own finding to the judge', () => {
      // ARRANGE
      const cases = casesOf('review').filter(usesRubric);

      // ACT
      const wrong = cases.filter(
        ({ vars, assert = [] }) =>
          !vars?.finding || !assert.some(({ type, value }) => type === 'llm-rubric' && value === RUBRIC_WITH_FINDING),
      );

      // ASSERT
      expect(cases.length).toBeGreaterThan(0);
      expect(wrong).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('flags-planted-defect', () => {
    it('fails when a case outside the review suite names this rubric', () => {
      // ARRANGE
      const others = readdirSync(path.join(skill, 'cases')).filter((suite) => suite !== 'review');

      // ACT
      const naming = others.filter((suite) => casesOf(suite).some(usesRubric));

      // ASSERT
      expect(naming).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('flags-planted-defect', () => {
    it('passes when the examples folder holds two wordings and one miss for each case', () => {
      // ARRANGE
      const expected = casesOf('review')
        .filter(usesRubric)
        .flatMap(({ metadata }) => WORDINGS.map((wording) => `${metadata.id}-${wording}.md`));

      // ACT
      const found = readdirSync(path.join(import.meta.dirname, 'examples')).sort();

      // ASSERT
      expect(found).toEqual(expected);
    });
  });
});
