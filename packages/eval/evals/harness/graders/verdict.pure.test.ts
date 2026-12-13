import { describe, expect, expectTypeOf, it } from 'vitest';
import { NOT_GRADED_OUTCOME, NOT_GRADED_PREFIX, notGraded, type Verdict, verdict } from './verdict.pure.ts';

describe('verdict', () => {
  describe('success cases', () => {
    it('builds a pass with score 1 and the reason it was given', () => {
      // ARRANGE
      const reason = 'dispatches name haiku';

      // ACT
      const result = verdict(true, reason);

      // ASSERT
      expect(result).toEqual({ pass: true, score: 1, reason });
    });

    it('builds a fail with score 0', () => {
      // ARRANGE
      const reason = 'no subagent dispatch in the run';

      // ACT
      const result = verdict(false, reason);

      // ASSERT
      expect(result).toEqual({ pass: false, score: 0, reason });
    });
  });

  describe('failure cases', () => {
    it('is the only way, beside notGraded, to make a Verdict: a bare result object is not one', () => {
      // ARRANGE
      const bare = { pass: true, score: 1, reason: 'made by hand' };

      // ASSERT
      expectTypeOf(bare).not.toMatchTypeOf<Verdict>();
      expectTypeOf(verdict(true, 'x')).toEqualTypeOf<Verdict>();
      expectTypeOf(notGraded('x')).toEqualTypeOf<Verdict>();
    });
  });

  describe('edge cases', () => {
    it('leaves a graded verdict without an outcome, so only not graded rows carry one', () => {
      // ACT
      const result = verdict(true, 'fine');

      // ASSERT
      expect(result).not.toHaveProperty('metadata');
    });
  });
});

describe('notGraded', () => {
  describe('success cases', () => {
    it('passes in promptfoo with metadata.outcome not-graded and a reason that starts not graded:', () => {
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
    it('refuses an empty reason, because a reader could not tell why nothing was graded', () => {
      // ACT
      const build = () => notGraded('  ');

      // ASSERT
      expect(build).toThrow(/reason/);
    });
  });

  describe('edge cases', () => {
    it('does not prefix a reason that already starts with not graded:', () => {
      // ARRANGE
      const reason = `${NOT_GRADED_PREFIX} no tool calls`;

      // ACT
      const result = notGraded(reason);

      // ASSERT
      expect(result.reason).toBe(reason);
    });
  });
});
