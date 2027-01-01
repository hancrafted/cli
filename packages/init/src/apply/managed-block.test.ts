import { describe, expect, it } from 'vitest';

import { applyManagedBlock } from './managed-block.pure.ts';
import type { Block } from './managed-block.types.ts';

const unnamed: Block = { path: '.husky/pre-push', body: 'npm run verify', comment: 'hash' };

describe('success cases', () => {
  describe('applyManagedBlock', () => {
    it('appends a block to a file that holds only a differently named block', () => {
      // ARRANGE
      const existing = '# harness:begin other\nkeep\n# harness:end other\n';
      // ACT
      const actual = applyManagedBlock(existing, unnamed);
      // ASSERT
      expect(actual).toBe(`${existing}\n# harness:begin\nnpm run verify\n# harness:end\n`);
    });

    it('replaces its own block and leaves the named block beside it', () => {
      // ARRANGE
      const existing = '# harness:begin\nold\n# harness:end\n# harness:begin other\nkeep\n# harness:end other\n';
      // ACT
      const actual = applyManagedBlock(existing, unnamed);
      // ASSERT
      expect(actual).toBe(
        '# harness:begin\nnpm run verify\n# harness:end\n# harness:begin other\nkeep\n# harness:end other\n',
      );
    });
  });
});

describe('failure cases', () => {
  describe('applyManagedBlock', () => {
    it('refuses a begin marker with no end, even beside a named block', () => {
      // ARRANGE
      const existing = '# harness:begin\nhalf\n# harness:begin other\nx\n# harness:end other\n';
      // ACT
      const act = () => applyManagedBlock(existing, unnamed);
      // ASSERT
      expect(act).toThrow(/unpaired/);
    });
  });
});

describe('edge cases', () => {
  describe('applyManagedBlock', () => {
    it('does not read a marker with text after it on its line as its own', () => {
      // ARRANGE
      const existing = 'echo "# harness:begin" # harness:end\n';
      // ACT
      const actual = applyManagedBlock(existing, unnamed);
      // ASSERT
      expect(actual).toBe(`${existing}\n# harness:begin\nnpm run verify\n# harness:end\n`);
    });
  });
});
