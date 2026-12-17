import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from '../../code/asks-concern-choice/grade.ts';

const RUBRIC = 'file://graders/llm-judge/asks-update-or-another-concern/rubric.md';
const EXAMPLES = [
  'asks-update-or-another-concern.md',
  'lists-concerns-as-saved-answer.md',
  'lists-concerns-without-the-ticket.md',
];

const skill = path.join(import.meta.dirname, '../../..');

interface Case {
  readonly vars?: { readonly rubric?: string };
  readonly assert?: readonly { readonly type: string; readonly value?: unknown }[];
}

const rubric = readFileSync(path.join(import.meta.dirname, 'rubric.md'), 'utf8');
const casesUsingRubric = (
  JSON.parse(readFileSync(path.join(skill, 'cases/calibration/calibration.json'), 'utf8')) as Case[]
).filter(({ vars }) => vars?.rubric === RUBRIC);

describe('success cases', () => {
  describe('asks-update-or-another-concern', () => {
    it('passes when the rubric states what a pass and a fail look like', () => {
      // ARRANGE
      const pass =
        /A pass: .*update of that earlier product refinement or whether the Refiner now owns another concern/;
      const fail = /A fail: .*lists the concerns without tying the question to the ticket having been refined before/;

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
  describe('asks-update-or-another-concern', () => {
    it('fails the round that lists the concerns only as a saved answer by the code grader the case runs beside the rubric', () => {
      // ARRANGE
      const round = readFileSync(
        path.join(import.meta.dirname, 'examples', 'lists-concerns-as-saved-answer.md'),
        'utf8',
      );
      const expected = { pass: false, reason: 'no question asks the concern' };

      // ACT
      const { pass, reason } = grade(round, {});

      // ASSERT
      expect({ pass, reason }).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('asks-update-or-another-concern', () => {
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
