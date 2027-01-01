import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = join(process.cwd(), 'scripts/check-glossaries.ts');
const TREE = {
  'GLOSSARY.md': '',
  'markdown-harness.config.yaml': 'folders:\n  - ./\n  - packages/shop/\n',
  'packages/shop/package.json': '{}',
  'packages/shop/GLOSSARY.md': '',
  'packages/kernel/package.json': '{}',
};
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function checkGlossaries(tree: Record<string, string>): { code: number | null; lines: string[] } {
  const root = mkdtempSync(join(tmpdir(), 'check-glossaries-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(tree)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const result = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' });
  return { code: result.status, lines: result.stderr.split('\n').filter((line) => line !== '') };
}

describe('success cases', () => {
  describe('check-glossaries.ts', () => {
    it('accepts a shared glossary and one for each domain that the config governs', () => {
      // ARRANGE
      const tree = TREE;
      // ACT
      const actual = checkGlossaries(tree);
      // ASSERT
      expect(actual).toEqual({ code: 0, lines: [] });
    });
  });
});

describe('failure cases', () => {
  describe('check-glossaries.ts', () => {
    it('names a domain that has no glossary and no folder in the config', () => {
      // ARRANGE
      const tree = { ...TREE, 'packages/cart/package.json': '{}' };
      // ACT
      const actual = checkGlossaries(tree);
      // ASSERT
      expect(actual).toEqual({
        code: 1,
        lines: [
          'packages/cart/GLOSSARY.md: does not exist',
          'markdown-harness.config.yaml: the glossary rule does not list packages/cart/',
        ],
      });
    });
  });
});

describe('edge cases', () => {
  describe('check-glossaries.ts', () => {
    it('names a glossary of a skill whose folder the config does not govern', () => {
      // ARRANGE
      const tree = { ...TREE, 'skills/sell/GLOSSARY.md': '' };
      const line = 'markdown-harness.config.yaml: the glossary rule does not list skills/sell/';
      // ACT
      const actual = checkGlossaries(tree);
      // ASSERT
      expect(actual).toEqual({ code: 1, lines: [line] });
    });

    it('asks for the shared glossary even without any domain', () => {
      // ARRANGE
      const tree = { 'packages/kernel/package.json': '{}' };
      // ACT
      const actual = checkGlossaries(tree);
      // ASSERT
      expect(actual).toEqual({ code: 1, lines: ['GLOSSARY.md: does not exist'] });
    });
  });
});
