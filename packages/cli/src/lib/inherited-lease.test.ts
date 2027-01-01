import { describe, expect, it } from 'vitest';

import { formatInheritedLease, parseInheritedLease } from './inherited-lease.pure.ts';

describe('success cases', () => {
  describe('parseInheritedLease', () => {
    it('reads the lease id and the cpu it was granted', () => {
      // ARRANGE
      const value = '4242-1700000000000-1-3:7';
      // ACT
      const actual = parseInheritedLease(value);
      // ASSERT
      expect(actual).toEqual({ id: '4242-1700000000000-1-3', cpu: 7 });
    });
  });

  describe('formatInheritedLease', () => {
    it('writes the value parseInheritedLease reads back', () => {
      // ARRANGE
      const lease = { id: 'unbounded-2', cpu: 4 } as never;
      // ACT
      const actual = parseInheritedLease(formatInheritedLease(lease));
      // ASSERT
      expect(actual).toEqual(lease);
    });
  });
});

describe('failure cases', () => {
  describe('parseInheritedLease', () => {
    it('answers nothing for an unset, empty or malformed value', () => {
      // ARRANGE
      const values = [undefined, '', 'nocolon', 'id:', ':3', 'id:x', 'id:-1', 'id:2.5'];
      // ACT
      const actual = values.map(parseInheritedLease);
      // ASSERT
      expect(actual.every((lease) => lease === undefined)).toBe(true);
    });

    it('answers nothing for a lease with no cpu, since a child cannot run inside zero cpu', () => {
      // ARRANGE
      const value = 'id:0';
      // ACT
      const actual = parseInheritedLease(value);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('parseInheritedLease', () => {
    it('splits at the last colon, so an id may carry one', () => {
      // ARRANGE
      const value = 'host:1-2:5';
      // ACT
      const actual = parseInheritedLease(value);
      // ASSERT
      expect(actual).toEqual({ id: 'host:1-2', cpu: 5 });
    });
  });
});
