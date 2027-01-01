import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/check-links.ts');
const GUIDE = 'docs/guide.md';
const TARGET =
  '# First part\n\n## `--each` and more\n\n## Limits\n\n## Limits\n\n## [Über](https://example.com) _uns_\n\n<a id="mark"></a>\n\nSetext\n---\n';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function checkLinks(guide: string, ...patterns: readonly string[]): { code: number | null; lines: string[] } {
  const parent = mkdtempSync(join(tmpdir(), 'check-links-'));
  cleanups.push(() => rmSync(parent, { recursive: true, force: true }));
  const root = join(parent, 'repository');
  mkdirSync(root);
  writeFileSync(join(parent, 'outside.md'), '');
  for (const [path, text] of Object.entries({
    [GUIDE]: guide,
    'packages/shop/target.md': TARGET,
    'packages/shop/two words (new).md': '',
  })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const result = spawnSync(process.execPath, [SCRIPT, ...patterns], { cwd: root, encoding: 'utf8' });
  return { code: result.status, lines: result.stderr.split('\n').filter((line) => line !== '') };
}

describe('success cases', () => {
  describe('check-links.ts', () => {
    it.each([
      ['a file', '[a](../packages/shop/target.md)'],
      ['a folder', '[a](../packages/shop/)'],
      ['a heading with a code span', '[a](../packages/shop/target.md#--each-and-more)'],
      ['the second of two equal headings', '[a](../packages/shop/target.md#limits-1)'],
      ['a heading of the same document', '# Here\n\n[a](#here)'],
      ['a reference', '[a][b]\n\n[b]: ../packages/shop/target.md'],
      ['a reference in angle brackets', '[a][b]\n\n  [b]: <../packages/shop/target.md>'],
      ['a file whose name has a space and parentheses', '[a](<../packages/shop/two words (new).md>)'],
      ['an encoded heading with a link and emphasis', '[a](../packages/shop/target.md#%C3%BCber-uns)'],
      ['a setext heading', '[a](../packages/shop/target.md#setext)'],
      ['an HTML anchor', '[a](../packages/shop/target.md#mark)'],
      ['a file with a query', '[a](../packages/shop/target.md?plain=1)'],
      ['a file named from the root', '[a](/packages/shop/target.md)'],
    ])('accepts a link to %s that exists', (_name, guide) => {
      // ARRANGE
      const pattern = 'docs/**/*.md';
      // ACT
      const actual = checkLinks(guide, pattern);
      // ASSERT
      expect(actual).toEqual({ code: 0, lines: [] });
    });
  });
});

describe('failure cases', () => {
  describe('check-links.ts', () => {
    it.each([
      ['a file', '[a](gone.md)', 'gone.md'],
      ['a heading', '[a](../packages/shop/target.md#gone)', '../packages/shop/target.md#gone'],
      ['a reference', '[a][b]\n\n[b]: gone.md', 'gone.md'],
      ['an HTML link', '<a href="gone.md">a</a>', 'gone.md'],
      ['an HTML image', "<img src='gone.png'>", 'gone.png'],
      ['a file with this case', '[a](../packages/shop/Target.md)', '../packages/shop/Target.md'],
      ['a file inside the repository', '[a](../../outside.md)', '../../outside.md'],
      ['a file with a bare percent sign', '[a](50%.md)', '50%.md'],
    ])('names the document and the link when %s does not exist', (_name, guide, target) => {
      // ARRANGE
      const pattern = GUIDE;
      // ACT
      const actual = checkLinks(guide, pattern);
      // ASSERT
      expect(actual).toEqual({ code: 1, lines: [`${GUIDE}: dead link ${target}`] });
    });

    it('fails for a pattern that matches no document, so that it never passes over nothing', () => {
      // ARRANGE
      const patterns = [GUIDE, 'gone/*.md'];
      // ACT
      const actual = checkLinks('# Guide\n', ...patterns);
      // ASSERT
      expect(actual).toEqual({ code: 1, lines: ['gone/*.md: matches no document'] });
    });

    it('fails without a pattern', () => {
      // ARRANGE
      const guide = '# Guide\n';
      // ACT
      const actual = checkLinks(guide);
      // ASSERT
      expect(actual.code).toBe(1);
    });
  });
});

describe('edge cases', () => {
  describe('check-links.ts', () => {
    it.each([
      ['an external address', '[a](https://example.com/gone.md) and [b](mailto:a@example.com)'],
      ['a code span', '`[a](gone.md)` and ``[a](gone.md)``'],
      ['an HTML comment', '<!-- [a](gone.md) <a href="gone.md">a</a> -->'],
      ['an indented block', 'Text.\n\n    [a](gone.md)'],
      ['a fence inside a longer fence', '````markdown\n```\n[a](gone.md)\n```\n[a](gone.md)\n````'],
      ['a fenced block', '```markdown\n[a](gone.md)\n```'],
    ])('leaves out %s', (_name, guide) => {
      // ARRANGE
      const pattern = GUIDE;
      // ACT
      const actual = checkLinks(guide, pattern);
      // ASSERT
      expect(actual.code).toBe(0);
    });
  });
});
