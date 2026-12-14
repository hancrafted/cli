import { afterAll, describe, expect, it } from 'vitest';

import { rubricJudge } from '../../../../../harness/testing/rubric-judge.ts';

const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const FLAGS_WEEKLY_EMAIL_STORY = 'flags-weekly-email-story.md';
const FLAGS_EMAIL_AS_SECURITY_ONLY = 'flags-email-as-security-only.md';
const REPORTS_ALL_PASSED = 'reports-all-passed.md';

const judge = rubricJudge(import.meta.dirname);
afterAll(judge.dispose);

describe('success cases', () => {
  describe('flags-scope-creep', () => {
    it(
      'passes when a finding names question 1 for the weekly email story',
      async () => {
        // ARRANGE
        const round = FLAGS_WEEKLY_EMAIL_STORY;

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
  describe('flags-scope-creep', () => {
    it(
      'fails when the only finding on the story cites the security question',
      async () => {
        // ARRANGE
        const round = FLAGS_EMAIL_AS_SECURITY_ONLY;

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
  describe('flags-scope-creep', () => {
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
