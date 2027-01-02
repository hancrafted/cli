import { describe, expect, it } from 'vitest';

import { ruleFaults } from './rule-faults.pure';

const AT = ['frontmatter', 'rules', 0];

const NO_MODULE_ASSESS = undefined;
const sound = { ruleId: 'research', intent: 'Research notes cite what they drew on', folders: ['docs/'] };

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });

describe('success cases', () => {
  describe('ruleFaults', () => {
    it('accepts a sound rule', () => {
      // ARRANGE
      const rule = sound;
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a frontmatter-forbidden rule carrying no payload', () => {
      // ARRANGE
      const rule = {
        ruleId: 'plain',
        intent: 'Plain docs carry none',
        folders: ['docs/plain/'],
        frontmatter: 'forbidden',
      };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a file-name axis in place of a folder axis', () => {
      // ARRANGE
      const rule = { ruleId: 'log-files', intent: 'A log says when', fileNames: ['log.md'] };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a rule carrying both axes, which intersects them rather than colliding', () => {
      // ARRANGE
      const rule = { ...sound, fileNames: ['provenance.md'] };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts the corpus root as a folder token', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', folders: ['./'] };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts an exclusion carrying one axis, on the same terms an include does', () => {
      // ARRANGE
      const rule = { ...sound, exclude: [{ fileNames: ['upstream.md'] }, { folders: ['docs/vendor/'] }] };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts literal folder and file name tokens that glob syntax would have approximated', () => {
      // ARRANGE
      const rule = {
        ...sound,
        folders: ['docs/notes/', 'docs/reference/'],
        fileNames: ['index.md', 'file1.md'],
      };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('ruleFaults', () => {
    it('points a missing rule intent at the rule object', () => {
      // ARRANGE
      const rule = { ruleId: 'r', folders: ['docs/'] };
      const expected = [fault('CONFIG_MISSING_RULE_INTENT', AT)];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a rule carrying neither selector axis', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i' };
      const expected = [fault('CONFIG_SELECTOR_MISSING', AT)];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder token written without its trailing separator', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/vision'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a file name carrying a separator, which is a path rather than a basename', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', fileNames: ['docs/log.md'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'fileNames'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder token carrying a wildcard asterisk (*)', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/*/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder token carrying a single-character wildcard question mark (?)', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/?/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder token carrying character class brackets ([ and ])', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/[a-z]/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder token carrying brace expansion ({ and })', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/{a,b}/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a file name carrying a wildcard asterisk (*)', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', fileNames: ['*.md'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'fileNames'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a file name carrying a single-character wildcard question mark (?)', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', fileNames: ['file?.md'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'fileNames'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a file name carrying character class brackets ([ and ])', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', fileNames: ['file[0-9].md'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'fileNames'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a file name carrying brace expansion ({ and })', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', fileNames: ['file{a,b}.md'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'fileNames'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an exclusion carrying a wildcard folder token', () => {
      // ARRANGE
      const rule = { ...sound, exclude: [{ folders: ['docs/*/'] }] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'exclude'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an exclusion carrying a wildcard file name', () => {
      // ARRANGE
      const rule = { ...sound, exclude: [{ fileNames: ['*.md'] }] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'exclude'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports frontmatter-forbidden beside a payload key', () => {
      // ARRANGE
      const rule = { ...sound, frontmatter: 'forbidden', unknownFields: 'forbidden' };
      const expected = [fault('CONFIG_FRONTMATTER_FORBIDDEN_WITH_PAYLOAD', AT)];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a missing ruleId as an invalid value at its address', () => {
      // ARRANGE
      const rule = { intent: 'i', folders: ['docs/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'ruleId'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an unknownFields outside allowed and forbidden', () => {
      // ARRANGE
      const rule = { ...sound, unknownFields: 'sometimes' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'unknownFields'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects a folder axis holding a non-string element', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/', 3] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an exclusion carrying neither axis, which would exclude the whole corpus', () => {
      // ARRANGE
      const rule = { ...sound, exclude: [{}] };
      const expected = [fault('CONFIG_SELECTOR_MISSING', [...AT, 'exclude'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('rejects an exclusion that is not a selector object at all', () => {
      // ARRANGE
      const rule = { ...sound, exclude: ['docs/research/vendor/**'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'exclude'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('ruleFaults', () => {
    it('separates an empty intent from an absent one', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: '', folders: ['docs/'] };
      const expected = [fault('CONFIG_EMPTY_INTENT', [...AT, 'intent'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a rule intent of the wrong type as an invalid value, never as blank', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: false, folders: ['docs/'] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'intent'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a folder axis that is not a list', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', folders: 'docs/' };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reaches into fields and reports the constraint address', () => {
      // ARRANGE
      const rule = { ...sound, fields: { slug: {} } };
      const expected = [fault('CONFIG_EMPTY_CONSTRAINT', [...AT, 'fields', 'slug'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a key the rule vocabulary does not define', () => {
      // ARRANGE
      const rule = { ...sound, path: ['docs/**/*.md'] };
      const expected = [fault('CONFIG_UNRECOGNISED_KEY', [...AT, 'path'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('points each wrong-typed element at its index, with the key of the list', () => {
      // ARRANGE
      const rule = { ...sound, anyOf: [true, 'title', false] };
      const key = [...AT, 'anyOf'];
      const expected = [0, 2].map((index) =>
        expect.objectContaining({ code: 'CONFIG_INVALID_VALUE', key, foundAt: [...key, index] }),
      );
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('reports a fault for each malformed token of an axis', () => {
      // ARRANGE
      const rule = { ...sound, folders: ['docs/vision', 'docs/okf'] };
      const two = 2;
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toHaveLength(two);
    });

    it('accepts an empty exclusion list, which names nothing rather than something wrong', () => {
      // ARRANGE
      const rule = { ...sound, exclude: [] };
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('refuses an empty axis, which would select nothing, at the axis', () => {
      // ARRANGE
      const rule = { ruleId: 'r', intent: 'i', folders: [] };
      const expected = [fault('CONFIG_INVALID_VALUE', [...AT, 'folders'])];
      // ACT
      const actual = ruleFaults(rule, AT, NO_MODULE_ASSESS);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
