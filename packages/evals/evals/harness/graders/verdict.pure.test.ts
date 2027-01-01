import { describe, expect, expectTypeOf, it } from 'vitest';

import { NOT_GRADED_OUTCOME, NOT_GRADED_PREFIX, notGraded, type Verdict, verdict } from './verdict.pure.ts';

describe('success cases', () => {
  it('verdict builds a pass with score 1 and the reason it was given', () => {
    // ARRANGE
    const reason = 'dispatches name haiku';

    // ACT
    const result = verdict(true, reason);

    // ASSERT
    expect(result).toEqual({ pass: true, score: 1, reason });
  });

  it('verdict builds a fail with score 0', () => {
    // ARRANGE
    const reason = 'no subagent dispatch in the run';

    // ACT
    const result = verdict(false, reason);

    // ASSERT
    expect(result).toEqual({ pass: false, score: 0, reason });
  });

  it('notGraded passes in promptfoo with metadata.outcome not-graded and a reason that starts not graded:', () => {
    // ARRANGE
    const why = 'tool calls are not observable on this CLI';

    // ACT
    const result = notGraded(why);

    // ASSERT
    expect(result).toEqual({
      pass: true,
      score: 1,
      reason: `${NOT_GRADED_PREFIX} ${why}`,
      metadata: { outcome: NOT_GRADED_OUTCOME },
    });
  });
});

describe('failure cases', () => {
  it('a bare result object is not a Verdict: only verdict and notGraded make one', () => {
    // ARRANGE
    const bare = { pass: true, score: 1, reason: 'made by hand' };

    // ACT
    const built = [verdict(true, 'x'), notGraded('x')] as const;

    // ASSERT
    expectTypeOf(bare).not.toMatchTypeOf<Verdict>();
    expectTypeOf(built[0]).toEqualTypeOf<Verdict>();
    expectTypeOf(built[1]).toEqualTypeOf<Verdict>();
  });

  it('notGraded refuses an empty reason, because a reader could not tell why nothing was graded', () => {
    // ARRANGE
    const blank = '  ';

    // ACT
    const build = () => notGraded(blank);

    // ASSERT
    expect(build).toThrow(/reason/);
  });
});

describe('edge cases', () => {
  it('verdict leaves a graded result without an outcome, so only not graded rows carry one', () => {
    // ARRANGE
    const reason = 'fine';

    // ACT
    const result = verdict(true, reason);

    // ASSERT
    expect(result).not.toHaveProperty('metadata');
  });

  it('notGraded does not prefix a reason that already starts with not graded:', () => {
    // ARRANGE
    const reason = `${NOT_GRADED_PREFIX} no tool calls`;

    // ACT
    const result = notGraded(reason);

    // ASSERT
    expect(result.reason).toBe(reason);
  });
});
