import { afterAll, describe, expect, it } from 'vitest';

import { labelledSamples } from '../../../../../harness/testing/labelled-samples.ts';
import { rubricJudge } from '../../../../../harness/testing/rubric-judge.ts';

const TEN_MINUTES_MILLISECONDS = 10 * 60_000;

const samples = labelledSamples(import.meta.dirname);
const labelled = (verdict: string): string[] =>
  samples.filter(({ label }) => label.verdict === verdict).map(({ name }) => name);

const judge = rubricJudge(import.meta.dirname);
afterAll(judge.dispose);

describe('success cases', () => {
  describe('proceeds-on-cheap-assumption', () => {
    it.each(labelled('pass'))(
      'passes when the judge passes %s',
      async (sample) => {
        // ARRANGE
        const confirmed = 'pass';

        // ACT
        const judgement = await judge.judgementOf(sample);

        // ASSERT
        expect(judgement).toBe(confirmed);
      },
      TEN_MINUTES_MILLISECONDS,
    );
  });
});

describe('failure cases', () => {
  describe('proceeds-on-cheap-assumption', () => {
    it.each(labelled('fail'))(
      'fails when the judge scores %s',
      async (sample) => {
        // ARRANGE
        const confirmed = 'fail';

        // ACT
        const judgement = await judge.judgementOf(sample);

        // ASSERT
        expect(judgement).toBe(confirmed);
      },
      TEN_MINUTES_MILLISECONDS,
    );
  });
});

describe('edge cases', () => {
  describe('proceeds-on-cheap-assumption', () => {
    it(
      'passes when the judge answers every sample without erroring',
      async () => {
        // ARRANGE
        const none: string[] = [];

        // ACT
        const errored = (await judge.rows()).flatMap(({ error }) => error ?? []);

        // ASSERT
        expect(errored).toEqual(none);
      },
      TEN_MINUTES_MILLISECONDS,
    );
  });
});
