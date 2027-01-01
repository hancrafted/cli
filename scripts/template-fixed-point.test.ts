import { spawnSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import type { Tree } from './parity-init-diff.ts';
import { churnedFiles } from './template-churn.ts';

const file = (text: string) => ({ kind: 'file' as const, text, mode: 0o644 });

const source = 'packages/cli/src/main.ts';

describe('success cases', () => {
  describe('churnedFiles', () => {
    it('names no file when the formatter changed nothing', () => {
      // ARRANGE
      const tree: Tree = new Map([['ci.yml', file('on: push\n')]]);
      // ACT
      const churned = churnedFiles(tree, tree);
      // ASSERT
      expect(churned).toEqual([]);
    });
  });

  describe('the real render', () => {
    it('is an oxfmt fixed point in every file init renders', () => {
      // ARRANGE
      const args = ['scripts/template-fixed-point.ts', source];
      // ACT
      const ran = spawnSync(process.execPath, args, { encoding: 'utf8' });
      // ASSERT
      expect(ran.stderr).toBe('');
      expect(ran.status).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('churnedFiles', () => {
    it('names a file whose bytes the formatter changed, sorted', () => {
      // ARRANGE
      const rendered: Tree = new Map([
        ['b.json', file('{"a":1}')],
        ['a.yml', file('on: push \n')],
        ['c.json', file('{}\n')],
      ]);
      const formatted: Tree = new Map([
        ['b.json', file('{ "a": 1 }\n')],
        ['a.yml', file('on: push\n')],
        ['c.json', file('{}\n')],
      ]);
      // ACT
      const churned = churnedFiles(rendered, formatted);
      // ASSERT
      expect(churned).toEqual(['a.yml', 'b.json']);
    });
  });
});

describe('edge cases', () => {
  describe('churnedFiles', () => {
    it('names a file the formatter removed', () => {
      // ARRANGE
      const rendered: Tree = new Map([['gone.json', file('{}\n')]]);
      // ACT
      const churned = churnedFiles(rendered, new Map());
      // ASSERT
      expect(churned).toEqual(['gone.json']);
    });
  });
});
