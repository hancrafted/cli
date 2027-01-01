import { describe, expect, it } from 'vitest';

import { verifyCommand } from './verify-command.pure.ts';

describe('success cases', () => {
  describe('verifyCommand', () => {
    it('names the binary, the verify command and the plan', () => {
      // ARRANGE
      // ACT
      const actual = verifyCommand('all');
      // ASSERT
      expect(actual).toBe('hancrafted verify all');
    });

    it('puts the flags after the plan, so a hook asks for hook mode', () => {
      // ARRANGE
      // ACT
      const actual = verifyCommand('push', '--from-hook');
      // ASSERT
      expect(actual).toBe('hancrafted verify push --from-hook');
    });
  });

  describe('verifyCommand for the mutation gate', () => {
    it('runs the mutation gate of the verify command', () => {
      // ARRANGE
      // ACT
      const actual = [verifyCommand('mutation'), verifyCommand('mutation', '--gate')];
      // ASSERT
      expect(actual).toEqual(['hancrafted verify mutation', 'hancrafted verify mutation --gate']);
    });
  });
});

describe('failure cases', () => {
  describe('verifyCommand', () => {
    it('is typed to the plans verify knows, so the plan the old harness called verify cannot be written', () => {
      // ARRANGE
      // @ts-expect-error
      const actual = () => verifyCommand('verify');
      // ACT
      const text = actual();
      // ASSERT
      expect(text).toBe('hancrafted verify verify');
    });
  });
});

describe('edge cases', () => {
  describe('verifyCommand', () => {
    it('adds no trailing space without flags', () => {
      // ARRANGE
      // ACT
      const actual = verifyCommand('quick');
      // ASSERT
      expect(actual.endsWith(' ')).toBe(false);
    });
  });
});
