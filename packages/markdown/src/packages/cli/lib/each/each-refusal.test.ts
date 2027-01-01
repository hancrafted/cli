import { describe, expect, it } from 'vitest';

import { eachRefusal } from './each-refusal.impure.ts';

describe('success cases', () => {
  describe('eachRefusal', () => {
    it.each([
      ['check', ['check']],
      ['audit', ['audit']],
      ['a Module-scoped check', ['frontmatter', 'check']],
      ['a Module flag', ['check', '--frontmatter']],
    ])('accepts %s', (_label, rest) => {
      // ARRANGE
      // ACT
      const reason = eachRefusal(rest);
      // ASSERT
      expect(reason).toBeUndefined();
    });
  });
});

describe('failure cases', () => {
  describe('eachRefusal', () => {
    it.each([
      ['query', ['query', 'a.md']],
      ['assess', ['assess', 'a.md']],
      ['an unknown command', ['nonsense']],
      ['an unknown flag', ['check', '--nope']],
      ['a path operand', ['check', 'a.md']],
      ['--now', ['check', '--now', '2026-01-01T00:00:00Z']],
      ['--root', ['check', '--root', 'x']],
      ['--config', ['check', '--config', 'x.yaml']],
      ['--help', ['--help']],
    ])('refuses %s', (_label, rest) => {
      // ARRANGE
      // ACT
      const reason = eachRefusal(rest);
      // ASSERT
      expect(typeof reason).toBe('string');
    });
  });
});

describe('edge cases', () => {
  describe('eachRefusal', () => {
    it('reads no command as check, as the plain invocation does', () => {
      // ARRANGE
      const rest: string[] = [];
      // ACT
      const reason = eachRefusal(rest);
      // ASSERT
      expect(reason).toBeUndefined();
    });
  });
});
