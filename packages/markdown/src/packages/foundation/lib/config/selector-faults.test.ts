import { describe, expect, it } from 'vitest';

import { invalidValue, unrecognisedKeys } from './key-faults.pure.ts';
import {
  axisFaults,
  exclusionFaults,
  selectorMissingFaults,
  textListFaults,
  tokensBy,
} from './selector-faults.pure.ts';

const AT = ['section', 'rules', 0];
const EXCLUDE_AT = [...AT, 'exclude'];
const faultWith = (code: string) => (key: readonly (string | number)[]) => expect.objectContaining({ code, key });
const invalid = faultWith('CONFIG_INVALID_VALUE');
const missing = faultWith('CONFIG_SELECTOR_MISSING');
const unrecognised = faultWith('CONFIG_UNRECOGNISED_KEY');

const EXTRA = { tags: tokensBy((token) => (token === '' ? 'must not be empty' : undefined), 'must name a tag') };

describe('success cases', () => {
  describe('selector faults', () => {
    it('finds nothing in well-formed axes, with or without a Module axis', () => {
      // ARRANGE
      const rule = {
        folders: ['docs/', './'],
        fileNames: ['index.md'],
        tags: ['note'],
        exclude: [{ folders: ['docs/v/'] }],
      };
      const expected = [[], [], []];
      // ACT
      const actual = [selectorMissingFaults(rule, AT, EXTRA), axisFaults(rule, AT, EXTRA), exclusionFaults(rule, AT)];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('counts a Module axis alone as a selector, and an empty Core axis as present', () => {
      // ARRANGE
      const expected: readonly unknown[] = [];
      // ACT
      const actual = [
        ...selectorMissingFaults({ tags: ['a'] }, AT, EXTRA),
        ...selectorMissingFaults({ folders: [] }, AT),
      ];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('names a value outside its type, and each key outside the vocabulary in written order', () => {
      // ARRANGE
      const written = { b: 1, a: 2, toString: 3 };
      const expected = [invalid(['x', 'y']), [unrecognised(['x', 'b']), unrecognised(['x', 'toString'])]];
      // ACT
      const actual = [invalidValue(['x', 'y'], 'is wrong'), unrecognisedKeys(written, { a: true }, ['x'])];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('finds nothing in an absent, empty or sound exclude', () => {
      // ARRANGE
      const sound = {
        exclude: [{ folders: ['d/'] }, { fileNames: ['a.md'] }, { folders: ['d/'], fileNames: ['a.md'] }],
      };
      const expected = [[], [], []];
      // ACT
      const actual = [{}, { exclude: [] }, sound].map((rule) => exclusionFaults(rule, AT));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('selector faults', () => {
    it('refuses a Rule carrying no axis at all', () => {
      // ARRANGE
      const expected = [missing(AT)];
      // ACT
      const actual = [selectorMissingFaults({ intent: 'x' }, AT), selectorMissingFaults({ intent: 'x' }, AT, EXTRA)];
      // ASSERT
      expect(actual).toEqual([expected, expected]);
    });

    it('refuses folder and file-name tokens the grammar rejects, one fault for each', () => {
      // ARRANGE
      const rule = { folders: ['docs', '/a/'], fileNames: ['d/f.md', '..'] };
      // ACT
      const actual = axisFaults(rule, AT);
      // ASSERT
      const [folders, fileNames] = [invalid([...AT, 'folders']), invalid([...AT, 'fileNames'])];
      expect(actual).toEqual([folders, folders, fileNames, fileNames]);
    });

    it('refuses a Module axis its own judge rejects, after Core axes', () => {
      // ARRANGE
      const rule = { folders: ['docs'], tags: ['ok', ''] };
      const expected = [invalid([...AT, 'folders']), invalid([...AT, 'tags'])];
      // ACT
      const actual = axisFaults(rule, AT, EXTRA);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an exclude that is not a list of mappings, at the key', () => {
      // ARRANGE
      const rules = [{ exclude: 'docs/' }, { exclude: ['docs/'] }];
      const expected = [[invalid(EXCLUDE_AT)], [invalid(EXCLUDE_AT)]];
      // ACT
      const actual = rules.map((rule) => exclusionFaults(rule, AT));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an exclusion axis of the wrong shape, an empty exclusion, and a malformed token, at the key', () => {
      // ARRANGE
      const rules = [{ exclude: [{ folders: 'docs/' }] }, { exclude: [{}] }, { exclude: [{ folders: ['docs'] }] }];
      const expected = [[invalid(EXCLUDE_AT)], [missing(EXCLUDE_AT)], [invalid(EXCLUDE_AT)]];
      // ACT
      const actual = rules.map((rule) => exclusionFaults(rule, AT));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports each wrong entry of an exclude at the key, in written order', () => {
      // ARRANGE
      const shapeThenAxisless = { exclude: [{ folders: 'x' }, {}] };
      const axislessThenShape = { exclude: [{}, { folders: 'x' }] };
      const [shape, axisless] = [invalid(EXCLUDE_AT), missing(EXCLUDE_AT)];
      const expected = [
        [shape, axisless],
        [axisless, shape],
      ];
      // ACT
      const actual = [exclusionFaults(shapeThenAxisless, AT), exclusionFaults(axislessThenShape, AT)];
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses a Module axis inside an exclusion as an unrecognised key, since exclusions are Core selectors', () => {
      // ARRANGE
      const rule = { exclude: [{ tags: ['draft'] }] };
      const expected = [unrecognised([...EXCLUDE_AT, 'tags'])];
      // ACT
      const actual = exclusionFaults(rule, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('selector faults', () => {
    it('reports an unrecognised exclusion key at each entry that carries it', () => {
      // ARRANGE
      const rule = {
        exclude: [
          { folders: ['a/'], filenames: ['a.md'], typo: true },
          { folders: ['b/'], filenames: ['b.md'], extra: 1 },
        ],
      };
      const expected = [
        unrecognised([...EXCLUDE_AT, 'filenames']),
        unrecognised([...EXCLUDE_AT, 'typo']),
        unrecognised([...EXCLUDE_AT, 'filenames']),
        unrecognised([...EXCLUDE_AT, 'extra']),
      ];
      // ACT
      const actual = exclusionFaults(rule, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports only the unrecognised key when an exclusion carries nothing else', () => {
      // ARRANGE
      const rule = { exclude: [{ filenames: ['x.md'] }] };
      const expected = [unrecognised([...EXCLUDE_AT, 'filenames'])];
      // ACT
      const actual = exclusionFaults(rule, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an empty Core axis at the axis, and leaves keys outside the axes alone', () => {
      // ARRANGE
      const rule = { folders: [], fileNames: [], intent: 'x', ruleId: 'r' };
      const expected = [invalid([...AT, 'folders']), invalid([...AT, 'fileNames'])];
      // ACT
      const actual = axisFaults(rule, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses an exclusion whose only axis is empty, at the key', () => {
      // ARRANGE
      const rule = { exclude: [{ folders: [] }] };
      const expected = [invalid(EXCLUDE_AT)];
      // ACT
      const actual = exclusionFaults(rule, AT);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports an axis that is no list at the axis, and an item that is no text at the item', () => {
      // ARRANGE
      const rule = { folders: 'docs/', tags: [7] };
      const expected = [
        { key: [...AT, 'folders'], wayOut: 'must be a list of texts' },
        { foundAt: [...AT, 'tags', 0], wayOut: '7 must be text' },
      ];
      // ACT
      const actual = axisFaults(rule, AT, EXTRA);
      // ASSERT
      expect(actual).toEqual(expected.map((fault) => expect.objectContaining(fault)));
    });

    it('points at the token that is wrong, in an axis and in an exclusion', () => {
      // ARRANGE
      const rule = { folders: ['a/', 'b'], exclude: [{ fileNames: ['a.md'] }, { folders: ['c'] }] };
      const expected = [
        { foundAt: [...AT, 'folders', 1], wayOut: '"b" must end with a slash: b/' },
        { foundAt: [...EXCLUDE_AT, 1, 'folders', 0], wayOut: '"c" must end with a slash: c/' },
      ];
      // ACT
      const actual = [...axisFaults(rule, AT), ...exclusionFaults(rule, AT)];
      // ASSERT
      expect(actual).toEqual(expected.map((fault) => expect.objectContaining(fault)));
    });

    it('tells a list of texts from everything else', () => {
      // ARRANGE
      const values = [[], ['a'], ['a', 1], 'a', undefined];
      const expected = [0, 0, 1, 1, 1];
      // ACT
      const actual = values.map((value) => textListFaults(value, AT).length);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
