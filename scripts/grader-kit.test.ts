import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { kitCopies, staleCopies } from './grader-kit.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'grader-kit-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const write = (path: string, contents: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
};

const SOURCE = 'packages/evals/evals/harness';
const COPY = 'packages/init/assets/grader-kit/guards.pure.ts.asset';

function seed(): Record<string, string> {
  write(`${SOURCE}/grader-kit.json`, JSON.stringify({ files: ['guards.pure.ts'] }));
  write(`${SOURCE}/guards.pure.ts`, 'export const kit = 1;\n');
  return kitCopies(root);
}

describe('success cases', () => {
  describe('kitCopies', () => {
    it('copies each manifest file to the init assets with the asset suffix', () => {
      // ARRANGE
      const expected = { [COPY]: 'export const kit = 1;\n' };

      // ACT
      const copies = seed();

      // ASSERT
      expect(copies).toEqual(expected);
    });
  });

  describe('staleCopies', () => {
    it('finds nothing when every copy equals its source', () => {
      // ARRANGE
      const copies = seed();
      write(COPY, 'export const kit = 1;\n');

      // ACT
      const stale = staleCopies(root, copies);

      // ASSERT
      expect(stale).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('staleCopies', () => {
    it('names a copy that is missing', () => {
      // ARRANGE
      const copies = seed();

      // ACT
      const stale = staleCopies(root, copies);

      // ASSERT
      expect(stale).toEqual([`missing: ${COPY}`]);
    });

    it('names a copy that differs from its source', () => {
      // ARRANGE
      const copies = seed();
      write(COPY, 'export const kit = 2;\n');

      // ACT
      const stale = staleCopies(root, copies);

      // ASSERT
      expect(stale).toEqual([`differs from its source: ${COPY}`]);
    });
  });
});

describe('edge cases', () => {
  describe('staleCopies', () => {
    it('names a copy that no manifest entry asks for', () => {
      // ARRANGE
      const copies = seed();
      write(COPY, 'export const kit = 1;\n');
      const extra = 'packages/init/assets/grader-kit/old.ts.asset';
      write(extra, '');

      // ACT
      const stale = staleCopies(root, copies);

      // ASSERT
      expect(stale).toEqual([`not in the kit manifest: ${extra}`]);
    });
  });
});
