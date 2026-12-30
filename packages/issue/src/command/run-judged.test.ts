import { describe, expect, it } from 'vitest';
import type { Basis } from '../record/decision.types.ts';
import { runJudged } from './run-judged.pure.ts';

const NEWEST = { agent: 'claude', model: 'm2', effort: 'high' } as Basis;

describe('success cases', () => {
  it('judges for the run of the newest decision when nothing is named', () => {
    // ARRANGE
    const asked = {};
    // ACT
    const actual = runJudged(asked, NEWEST);
    // ASSERT
    expect(actual).toEqual({ agent: 'claude', model: 'm2', effort: 'high' });
  });
});

describe('failure cases', () => {
  it('knows no model without a decision', () => {
    // ARRANGE
    const asked = {};
    // ACT
    const actual = runJudged(asked, undefined);
    // ASSERT
    expect(actual).toEqual({ agent: 'copilot', model: undefined, effort: undefined });
  });
});

describe('edge cases', () => {
  it('takes nothing from the newest decision as soon as one thing is named', () => {
    // ARRANGE
    const asked = { model: 'm1' };
    // ACT
    const actual = runJudged(asked, NEWEST);
    // ASSERT
    expect(actual).toEqual({ agent: 'copilot', model: 'm1', effort: undefined });
  });
});
