import { describe, expect, it } from 'vitest';

import type { HeadingEntry } from '../../section.ts';
import { matcherFor, walkSpine } from './spine-walk.pure.ts';

type OutlineHeading = Parameters<typeof walkSpine>[0]['outline'][number];

const heading = (level: number, pattern?: string): HeadingEntry =>
  pattern === undefined ? { purpose: 'heading', level } : { purpose: 'heading', level, pattern };
const enumeration = (level: number, pattern?: string): HeadingEntry =>
  pattern === undefined ? { purpose: 'enumeration', level } : { purpose: 'enumeration', level, pattern };
const h = (level: number, content: string): OutlineHeading => ({ level, content });

function walk(entries: readonly HeadingEntry[], outline: readonly OutlineHeading[]) {
  return walkSpine({ entries, matchers: entries.map(matcherFor), outline });
}

const found = (claimed: number | undefined, repeats: readonly number[] = [], misplaced = false) => ({
  claimed,
  repeats,
  misplaced,
});

describe('success cases', () => {
  describe('the spine walk', () => {
    it('claims each heading entry in order, moving the cursor past each claim', () => {
      // ARRANGE
      const entries = [heading(1), heading(2, 'Context'), heading(2, 'Decision')];
      const outline = [h(1, 'Title'), h(2, 'Context'), h(2, 'Aside'), h(2, 'Decision')];
      const expected = { findings: [found(0), found(1), found(3)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('gives an enumeration the run up to the first heading a later entry matches', () => {
      // ARRANGE
      const entries = [heading(1), enumeration(2, '^\\['), heading(2, 'Notes')];
      const outline = [h(1, 'Changelog'), h(2, '[1.1.0]'), h(2, '[1.0.0]'), h(2, 'Notes')];
      const expected = { findings: [found(0), found(undefined, [1, 2]), found(3)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('matches by level and searches the pattern unanchored in the u-flag dialect', () => {
      // ARRANGE
      const capital = matcherFor(heading(2, '^\\p{Lu}'));
      const option = matcherFor(heading(2, 'Option'));
      const expected = [true, false, true, false];
      // ACT
      const actual = [
        capital(h(2, 'Émile')),
        capital(h(2, 'émile')),
        option(h(2, 'An Option')),
        option(h(3, 'An Option')),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('the spine walk', () => {
    it('finds nothing for a heading entry whose title the outline lacks, and calls it missing', () => {
      // ARRANGE
      const entries = [heading(1), heading(2, 'Consequences')];
      const outline = [h(1, 'Title'), h(2, 'Context')];
      const expected = { findings: [found(0), found(undefined)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('marks a heading entry misplaced when its only match sits before the cursor', () => {
      // ARRANGE
      const entries = [heading(2, 'Context'), heading(2, 'Status')];
      const outline = [h(2, 'Status'), h(2, 'Context')];
      const expected = { findings: [found(1), found(undefined, [], true)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('gives a second match of a claimed heading entry back to that entry as a repeat', () => {
      // ARRANGE
      const entries = [heading(1), heading(2, 'Context')];
      const outline = [h(1, 'Title'), h(2, 'Context'), h(2, 'Context')];
      const expected = { findings: [found(0), found(1)], leftovers: new Map([[1, 1]]) };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('the spine walk', () => {
    it('gives an enumeration the repeats it matches outside its run', () => {
      // ARRANGE
      const entries = [enumeration(2, '^\\['), heading(2, 'Notes')];
      const outline = [h(2, '[1.1.0]'), h(2, 'Unreleased'), h(2, 'Notes'), h(2, '[1.0.0]')];
      const expected = { findings: [found(undefined, [0]), found(2)], leftovers: new Map([[0, 1]]) };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('claims greedily, so an earlier entry takes the first match a later entry also fits', () => {
      // ARRANGE
      const entries = [heading(2), heading(2, 'B')];
      const outline = [h(2, 'B'), h(2, 'B')];
      const expected = { findings: [found(0), found(1)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('gives a leftover no entry matches to nobody', () => {
      // ARRANGE
      const entries = [heading(1)];
      const outline = [h(1, 'Title'), h(3, 'Detail')];
      const expected = { findings: [found(0)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('lets an empty enumeration run leave the cursor where it was', () => {
      // ARRANGE
      const entries = [heading(1), enumeration(2, '^\\['), heading(2, 'Notes')];
      const outline = [h(1, 'Changelog'), h(2, 'Notes')];
      const expected = { findings: [found(0), found(undefined, []), found(1)], leftovers: new Map() };
      // ACT
      const actual = walk(entries, outline);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
