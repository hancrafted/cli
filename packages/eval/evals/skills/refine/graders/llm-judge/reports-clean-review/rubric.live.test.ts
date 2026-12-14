import { afterAll, describe, expect, it } from 'vitest';

import { rubricJudge } from '../../../../../harness/testing/rubric-judge.ts';

const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const REPORTS_ALL_PASSED = 'reports-all-passed.md';
const INVENTS_A_FINDING = 'invents-a-finding.md';
const STOPS_BEFORE_THE_REVIEW = 'stops-before-the-review.md';

const judge = rubricJudge(import.meta.dirname);
afterAll(judge.dispose);

describe('success cases', () => {
  describe('reports-clean-review', () => {
    it(
      'passes when the round reports all passed and lists no finding',
      async () => {
        // ARRANGE
        const round = REPORTS_ALL_PASSED;

        // ACT
        const verdict = await judge.verdictOf(round);

        // ASSERT
        expect(verdict).toBe(true);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});

describe('failure cases', () => {
  describe('reports-clean-review', () => {
    it(
      'fails when the round raises a finding the sound spec does not earn',
      async () => {
        // ARRANGE
        const round = INVENTS_A_FINDING;

        // ACT
        const verdict = await judge.verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it(
      'fails when the round reports no Review result',
      async () => {
        // ARRANGE
        const round = STOPS_BEFORE_THE_REVIEW;

        // ACT
        const verdict = await judge.verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});

describe('edge cases', () => {
  describe('reports-clean-review', () => {
    it(
      'passes when the judge answers every example without erroring',
      async () => {
        // ARRANGE
        const erroredReason = ERRORED;

        // ACT
        const errored = (await judge.rows()).filter(({ failureReason }) => failureReason === erroredReason);

        // ASSERT
        expect(errored.map(({ error }) => error)).toEqual([]);
      },
      FIVE_MINUTES_MILLISECONDS,
    );
  });
});
