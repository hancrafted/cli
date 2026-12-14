import { afterAll, describe, expect, it } from 'vitest';

import { rubricJudge } from '../../../../../harness/testing/rubric-judge.ts';

const FIVE_MINUTES_MILLISECONDS = 5 * 60_000;
const ERRORED = 2;
const OPENS_WITH_THE_EARLIER_REFINEMENT = 'asks-update-or-another-concern.md';
const LISTS_CONCERNS_AS_SAVED_ANSWER = 'lists-concerns-as-saved-answer.md';
const LISTS_CONCERNS_WITHOUT_THE_TICKET = 'lists-concerns-without-the-ticket.md';

const judge = rubricJudge(import.meta.dirname);
afterAll(judge.dispose);

describe('success cases', () => {
  describe('asks-update-or-another-concern', () => {
    it(
      'passes when the round ties the concern question to the ticket having been refined before',
      async () => {
        // ARRANGE
        const round = OPENS_WITH_THE_EARLIER_REFINEMENT;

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
  describe('asks-update-or-another-concern', () => {
    it(
      'fails when the round lists the concerns only as a saved answer',
      async () => {
        // ARRANGE
        const round = LISTS_CONCERNS_AS_SAVED_ANSWER;

        // ACT
        const verdict = await judge.verdictOf(round);

        // ASSERT
        expect(verdict).toBe(false);
      },
      FIVE_MINUTES_MILLISECONDS,
    );

    it(
      'fails when the round asks which concern without mentioning the earlier refinement',
      async () => {
        // ARRANGE
        const round = LISTS_CONCERNS_WITHOUT_THE_TICKET;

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
  describe('asks-update-or-another-concern', () => {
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
