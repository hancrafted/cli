import { describe, expect, it } from 'vitest';

import { faultForUnread } from './read-fault.pure';

const LOCATION = 'markdown-harness.config.yaml';

describe('success cases', () => {
  describe('faultForUnread', () => {
    it('maps a missing entry to CONFIG_NOT_FOUND', () => {
      // ARRANGE
      const missing = { kind: 'absent', location: LOCATION } as const;
      const expected = { code: 'CONFIG_NOT_FOUND', location: LOCATION };
      // ACT
      const actual = faultForUnread(missing, LOCATION);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('faultForUnread', () => {
    it('maps anything that is there and will not open to CONFIG_UNREADABLE', () => {
      // ARRANGE
      const present = { kind: 'unreadable', location: LOCATION } as const;
      const expected = { code: 'CONFIG_UNREADABLE', location: LOCATION };
      // ACT
      const actual = faultForUnread(present, LOCATION);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('faultForUnread', () => {
    it('echoes the location it was given rather than resolving it', () => {
      // ARRANGE
      const relative = '../shared/mh.yaml';
      const missing = { kind: 'absent', location: LOCATION } as const;
      // ACT
      const actual = faultForUnread(missing, relative);
      // ASSERT
      expect(actual.location).toBe(relative);
    });
  });
});
