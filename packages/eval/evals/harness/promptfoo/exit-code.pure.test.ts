import { describe, expect, it } from 'vitest';
import type { RunRow } from '../run-rows.types.ts';
import { exitCodeOf, FAILED_TESTS_CODE } from './exit-code.pure.ts';

const comparisons = [{ principle: 'with', baseline: 'without', skills: ['one'] }];

const row = (provider: string, success: boolean): RunRow => ({
  provider,
  description: 'a case',
  success,
  output: '',
  metadata: {},
  graders: [],
});

describe('success cases', () => {
  it('forgives a failure of the baseline when its partner ran and passed', () => {
    // ARRANGE
    const rows = [row('with', true), row('without', false)];

    // ACT
    const code = exitCodeOf({ code: FAILED_TESTS_CODE, rows, comparisons });

    // ASSERT
    expect(code).toBe(0);
  });
});

describe('failure cases', () => {
  it('fails a baseline-only run with a failing case, since there is nothing to compare it with', () => {
    // ARRANGE
    const rows = [row('without', false), row('without', true)];

    // ACT
    const code = exitCodeOf({ code: FAILED_TESTS_CODE, rows, comparisons });

    // ASSERT
    expect(code).toBe(1);
  });

  it('forgives no baseline whose own partner is absent, although another pair ran', () => {
    // ARRANGE
    const pairs = [...comparisons, { principle: 'other', baseline: 'without-other', skills: ['two'] }];
    const rows = [row('with', true), row('without', true), row('without-other', false)];

    // ACT
    const code = exitCodeOf({ code: FAILED_TESTS_CODE, rows, comparisons: pairs });

    // ASSERT
    expect(code).toBe(1);
  });
});

describe('edge cases', () => {
  it('passes a baseline-only run in which every case passed', () => {
    // ARRANGE
    const rows = [row('without', true)];

    // ACT
    const code = exitCodeOf({ code: 0, rows, comparisons });

    // ASSERT
    expect(code).toBe(0);
  });
});
