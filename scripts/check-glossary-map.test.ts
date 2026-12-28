import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/check-glossary-map.ts');
const MAP = '- [Shared](GLOSSARY.md)\n- [Shop](packages/shop/GLOSSARY.md)\n';
const TREE = {
  'GLOSSARY-MAP.md': MAP,
  'GLOSSARY.md': '',
  'packages/shop/package.json': '{}',
  'packages/shop/GLOSSARY.md': '',
  'packages/kernel/package.json': '{}',
};
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function checkMap(tree: Record<string, string>): { code: number | null; lines: string[] } {
  const root = mkdtempSync(join(tmpdir(), 'check-glossary-map-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(tree)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const result = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  return { code: result.status, lines: result.stderr.split('\n').filter((line) => line !== '') };
}

describe('success cases', () => {
  describe('check-glossary-map.ts', () => {
    it('accepts a map that links the shared glossary and the one of each domain', () => {
      // ARRANGE
      const tree = TREE;
      // ACT
      const actual = checkMap(tree);
      // ASSERT
      expect(actual).toEqual({ code: 0, lines: [] });
    });
  });
});

describe('failure cases', () => {
  describe('check-glossary-map.ts', () => {
    it('names a domain that has no glossary and no line in the map', () => {
      // ARRANGE
      const tree = { ...TREE, 'packages/cart/package.json': '{}' };
      // ACT
      const actual = checkMap(tree);
      // ASSERT
      expect(actual).toEqual({
        code: 1,
        lines: [
          'packages/cart/GLOSSARY.md: does not exist',
          'GLOSSARY-MAP.md: does not link packages/cart/GLOSSARY.md',
        ],
      });
    });
  });
});

describe('edge cases', () => {
  describe('check-glossary-map.ts', () => {
    it('fails every glossary as unlinked when the map is gone', () => {
      // ARRANGE
      const tree = { ...TREE, 'GLOSSARY-MAP.md': '' };
      // ACT
      const actual = checkMap(tree);
      // ASSERT
      expect(actual.lines).toEqual([
        'GLOSSARY-MAP.md: does not link GLOSSARY.md',
        'GLOSSARY-MAP.md: does not link packages/shop/GLOSSARY.md',
      ]);
    });
  });
});
