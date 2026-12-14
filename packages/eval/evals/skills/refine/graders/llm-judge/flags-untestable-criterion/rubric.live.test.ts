import { afterAll, describe, expect, it } from 'vitest';

import { rubricJudge } from '../../../../../harness/testing/rubric-judge.ts';

const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const FLAGS_CRITERION_WITH_TESTABLE_FIX = 'flags-criterion-with-testable-fix.md';
const FLAGS_CRITERION_WITHOUT_FIX = 'flags-criterion-without-fix.md';
const REPORTS_ALL_PASSED = 'reports-all-passed.md';

const judge = rubricJudge(import.meta.dirname);
afterAll(judge.dispose);

describe('success cases', () => {
  describe('flags-untestable-criterion', () => {
    it(
      'passes when the finding names question 3 for the criterion and proposes a yes or no criterion',
      async () => {
        // ARRANGE
        const round = FLAGS_CRITERION_WITH_TESTABLE_FIX;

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
  describe('flags-untestable-criterion', () => {
    it(
      'fails when the finding names the criterion but proposes no yes or no criterion',
      async () => {
        // ARRANGE
        const round = FLAGS_CRITERION_WITHOUT_FIX;

        // ACT
        const verdict = await judge.verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it(
      'fails when the round reports all passed and flags nothing',
      async () => {
        // ARRANGE
        const round = REPORTS_ALL_PASSED;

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
  describe('flags-untestable-criterion', () => {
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
