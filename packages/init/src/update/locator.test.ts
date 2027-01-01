import { describe, expect, it } from 'vitest';

import { partKey, pathOf, relPath } from './locator.pure.ts';
import type { Locator, RelPath } from './part.types.ts';

const at = (text: string): RelPath => relPath(text);

const typed = <T>(rows: readonly T[]): readonly T[] => rows;

describe('success cases', () => {
  describe('partKey', () => {
    it.each(
      typed<[Locator, string]>([
        [{ kind: 'file', path: at('ci.yml') }, 'file:ci.yml'],
        [{ kind: 'block', path: at('AGENTS.md'), name: 'docs', comment: 'html' }, 'block:AGENTS.md#docs'],
        [{ kind: 'json', path: at('package.json'), pointer: '/scripts/verify' }, 'json:package.json#/scripts/verify'],
        [
          {
            kind: 'jsonItem',
            path: at('.claude/settings.json'),
            pointer: '/permissions/allow',
            item: 'Bash(npm test)',
          },
          'jsonItem:.claude/settings.json#/permissions/allow=Bash(npm test)',
        ],
        [{ kind: 'line', path: at('.gitignore'), line: 'node_modules/' }, 'line:.gitignore#node_modules/'],
        [{ kind: 'link', path: at('.claude/rules/a.md') }, 'link:.claude/rules/a.md'],
        [{ kind: 'skill', name: 'drive' }, 'skill:drive'],
      ]),
    )('names %j', (locator, expected) => {
      // ARRANGE
      const wanted = expected;
      // ACT
      const actual = partKey(locator);
      // ASSERT
      expect(actual).toBe(wanted);
    });
  });

  describe('pathOf', () => {
    it('gives a file part its own path', () => {
      // ARRANGE
      const locator: Locator = { kind: 'file', path: at('ci.yml') };
      // ACT
      const actual = pathOf(locator);
      // ASSERT
      expect(actual).toBe('ci.yml');
    });

    it('gives a skill part the lock file', () => {
      // ARRANGE
      const locator: Locator = { kind: 'skill', name: 'drive' };
      // ACT
      const actual = pathOf(locator);
      // ASSERT
      expect(actual).toBe('skills-lock.json');
    });
  });
});

describe('failure cases', () => {
  describe('relPath', () => {
    it.each(['', '/etc/passwd', '../up.txt', 'a/../b', 'a\\b', './a', 'a//b', 'a/'])('rejects %j', (text) => {
      // ARRANGE
      const message = /path/;
      // ACT
      const attempt = () => relPath(text);
      // ASSERT
      expect(attempt).toThrow(message);
    });
  });
});

describe('edge cases', () => {
  describe('relPath', () => {
    it('keeps a dotfile folder path', () => {
      // ARRANGE
      const text = '.hancrafted/manifest.json';
      // ACT
      const actual = relPath(text);
      // ASSERT
      expect(actual).toBe(text);
    });
  });

  describe('partKey', () => {
    it('keeps two blocks in one file apart', () => {
      // ARRANGE
      const first: Locator = { kind: 'block', path: at('a.md'), name: 'one', comment: 'html' };
      const second: Locator = { ...first, name: 'two' };
      // ACT
      const actual = partKey(first);
      // ASSERT
      expect(actual).not.toBe(partKey(second));
    });

    it.each(
      typed<[string, Locator, Locator]>([
        [
          'a # in the path and a # in the block name',
          { kind: 'block', path: at('a#b'), name: 'c', comment: 'html' },
          { kind: 'block', path: at('a'), name: 'b#c', comment: 'html' },
        ],
        [
          'an = in the pointer and an = in the item',
          { kind: 'jsonItem', path: at('s.json'), pointer: '/a=b', item: 'c' },
          { kind: 'jsonItem', path: at('s.json'), pointer: '/a', item: 'b=c' },
        ],
        [
          'a # in the path and a # in the line',
          { kind: 'line', path: at('x#y'), line: 'z' },
          { kind: 'line', path: at('x'), line: 'y#z' },
        ],
        [
          'an escape in the path and the character it stands for',
          { kind: 'file', path: at('a%23b') },
          { kind: 'file', path: at('a#b') },
        ],
      ]),
    )('keeps apart two locators that differ only by %s', (_name, first, second) => {
      // ARRANGE
      const other = partKey(second);
      // ACT
      const actual = partKey(first);
      // ASSERT
      expect(actual).not.toBe(other);
    });
  });
});
