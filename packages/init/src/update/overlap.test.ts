import { describe, expect, it } from 'vitest';

import { partKey, relPath } from './locator.pure.ts';
import { nestParts } from './overlap.pure.ts';
import type { Locator, Part } from './part.types.ts';

const part = (locator: Locator, policy: Part['policy'] = 'tool'): Part => ({
  key: partKey(locator),
  locator,
  policy,
  shipped: { text: 'x' },
});

const AGENTS = relPath('AGENTS.md');
const seed: Locator = { kind: 'file', path: AGENTS };
const block: Locator = { kind: 'block', path: AGENTS, name: 'docs', comment: 'html' };
const line: Locator = { kind: 'line', path: AGENTS, line: 'x' };
const elsewhere: Locator = { kind: 'block', path: relPath('CLAUDE.md'), name: 'docs', comment: 'html' };

describe('success cases', () => {
  describe('nestParts', () => {
    it('gives a file part the locators of the other parts in its file', () => {
      // ARRANGE
      const parts = [part(seed, 'seed'), part(block), part(line), part(elsewhere)];
      // ACT
      const actual = nestParts(parts)[0].locator;
      // ASSERT
      expect(actual).toEqual({ kind: 'file', path: AGENTS, nested: [block, line] });
    });

    it('nests a skill part in a file part for the lock file', () => {
      // ARRANGE
      const lock: Locator = { kind: 'file', path: relPath('skills-lock.json') };
      const skill: Locator = { kind: 'skill', name: 'drive' };
      // ACT
      const actual = nestParts([part(lock, 'seed'), part(skill)])[0].locator;
      // ASSERT
      expect(actual).toEqual({ ...lock, nested: [skill] });
    });
  });
});

describe('failure cases', () => {
  describe('nestParts', () => {
    it('leaves every part that is not a file part as it was', () => {
      // ARRANGE
      const parts = [part(block), part(line), part(elsewhere)];
      // ACT
      const actual = nestParts(parts);
      // ASSERT
      expect(actual).toEqual(parts);
    });
  });
});

describe('edge cases', () => {
  describe('nestParts', () => {
    it('leaves a file part with nothing inside it without a nested list', () => {
      // ARRANGE
      const parts = [part(seed, 'seed'), part(elsewhere)];
      // ACT
      const actual = nestParts(parts);
      // ASSERT
      expect(actual).toEqual(parts);
    });

    it('does not nest a link at the same path', () => {
      // ARRANGE
      const parts = [part(seed, 'seed'), part({ kind: 'link', path: AGENTS })];
      // ACT
      const actual = nestParts(parts)[0];
      // ASSERT
      expect(actual).toEqual(parts[0]);
    });
  });
});
