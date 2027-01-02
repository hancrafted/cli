import { describe, expect, it } from 'vitest';

import { constraintFaults } from './constraint-faults.pure';

const AT = ['frontmatter', 'rules', 0, 'fields', 'slug'];

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });

describe('success cases', () => {
  describe('constraintFaults', () => {
    it('accepts a constraint stating something', () => {
      // ARRANGE
      const constraint = { presence: 'required', minLength: 3 };
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a pattern carrying its mandatory sibling intent', () => {
      // ARRANGE
      const constraint = { pattern: '^[a-z]+$', intent: 'Slugs are lowercase' };
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts every named presence state', () => {
      // ARRANGE
      const constraints = [{ presence: 'required' }, { presence: 'optional' }, { presence: 'forbidden' }];
      // ACT
      const actual = constraints.flatMap((constraint) => constraintFaults(constraint, AT));
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts every named format', () => {
      // ARRANGE
      const constraints = [{ format: 'datetime' }, { format: 'uri' }, { format: 'actor' }];
      // ACT
      const actual = constraints.flatMap((constraint) => constraintFaults(constraint, AT));
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('constraintFaults', () => {
    it('rejects a constraint object stating nothing', () => {
      // ARRANGE
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', AT)];
      // ACT
      const actual = constraintFaults({}, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('asks for the words of a pattern when its intent is empty, and never to remove the intent', () => {
      // ARRANGE
      const constraint = { pattern: '^[a-z]+$', intent: '' };
      // ACT
      const [actual] = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual.wayOut).toBe('is empty; write one sentence that says the pattern in words');
    });

    it('rejects a pattern with no sibling intent', () => {
      // ARRANGE
      const constraint = { pattern: '^[a-z]+$' };
      const expected = [fault('CONFIG_MISSING_PATTERN_INTENT', AT)];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a pattern that will not compile as a regex', () => {
      // ARRANGE
      const constraint = { pattern: '^[a-z', intent: 'unclosed class' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'pattern'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a key an allowed entry does not define', () => {
      // ARRANGE
      const constraint = {
        allowed: [{ value: 'log', intent: 'The update history of a scope', 'newest first.': null }],
      };
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', [...AT, 'allowed', 0, 'newest first.'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an allowed entry carrying no value', () => {
      // ARRANGE
      const constraint = { allowed: [{ intent: 'why' }] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'allowed', 0, 'value'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a key the constraint vocabulary does not define', () => {
      // ARRANGE
      const constraint = { presence: 'required', maxLenght: 3 };
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', [...AT, 'maxLenght'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a presence outside the three named states', () => {
      // ARRANGE
      const constraint = { presence: 'maybe' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'presence'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a format the vocabulary does not name', () => {
      // ARRANGE
      const constraint = { format: 'email' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'format'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a length bound holding a string that looks like a number', () => {
      // ARRANGE
      const constraint = { minLength: '3' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'minLength'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('constraintFaults', () => {
    it('rejects an intent written and left empty', () => {
      // ARRANGE
      const constraint = { presence: 'required', intent: '' };
      const expected = [fault('CONFIG_EMPTY_INTENT', [...AT, 'intent'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an intent of the wrong type as an invalid value, never as blank', () => {
      // ARRANGE
      const constraint = { presence: 'required', intent: 0, allowed: [{ value: 'reference', intent: false }] };
      const expected = [
        fault('CONFIG_INVALID_VALUE', [...AT, 'intent']),
        fault('CONFIG_INVALID_VALUE', [...AT, 'allowed', 0, 'intent']),
      ];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an empty intent on an allowed entry', () => {
      // ARRANGE
      const constraint = { allowed: [{ value: 'reference', intent: '' }] };
      const expected = [fault('CONFIG_EMPTY_INTENT', [...AT, 'allowed', 0, 'intent'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an allowed list that is not a list', () => {
      // ARRANGE
      const constraint = { allowed: 'reference' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'allowed'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a bare string where an allowed record belongs', () => {
      // ARRANGE
      const constraint = { allowed: ['reference'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'allowed', 0])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a blank pattern intent under one code, not two', () => {
      // ARRANGE
      const constraint = { pattern: '^[a-z]+$', intent: '' };
      const expected = [fault('CONFIG_EMPTY_INTENT', [...AT, 'intent'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a constraint that is not a mapping at all', () => {
      // ARRANGE
      const expected = [fault('CONFIG_INVALID_VALUE', AT)];
      // ACT
      const actual = constraintFaults('required', AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports every fault in one constraint rather than the first', () => {
      // ARRANGE
      const constraint = { nope: 1, intent: '' };
      const expected = [
        fault('CONFIG_UNRECOGNISED_KEY', [...AT, 'nope']),
        fault('CONFIG_EMPTY_INTENT', [...AT, 'intent']),
      ];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a presence key written and left blank', () => {
      // ARRANGE
      const constraint = { presence: null };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'presence'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports every out-of-type bound rather than the first', () => {
      // ARRANGE
      const constraint = { minItems: 'one', maxItems: true, maxItemLength: [] };
      const expected = [
        fault('CONFIG_INVALID_VALUE', [...AT, 'minItems']),
        fault('CONFIG_INVALID_VALUE', [...AT, 'maxItems']),
        fault('CONFIG_INVALID_VALUE', [...AT, 'maxItemLength']),
      ];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('accepts a bound of zero, which is a finite number like any other', () => {
      // ARRANGE
      const constraint = { maxItems: 0 };
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('rejects a bound of NaN, which a type check alone would admit', () => {
      // ARRANGE
      const constraint = { minLength: NaN };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'minLength'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an infinite bound, which fails in the same silent direction', () => {
      // ARRANGE
      const constraint = { maxItems: Infinity };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'maxItems'])];
      // ACT
      const actual = constraintFaults(constraint, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
