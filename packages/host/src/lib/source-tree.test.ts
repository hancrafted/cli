import type { AssetId } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { treeAssets } from './node-assets.impure.ts';
import { sourceTreeRoot } from './source-tree.impure.ts';

const HOST_MANIFEST = 'packages/host/package.json' as AssetId;

describe('success cases', () => {
  describe('sourceTreeRoot', () => {
    it('is the checkout that holds this host package', () => {
      // ARRANGE
      const assets = treeAssets(sourceTreeRoot());
      // ACT
      const actual = assets.text(HOST_MANIFEST);
      // ASSERT
      expect(actual).toContain('"@hancrafted/host"');
    });
  });
});

describe('failure cases', () => {
  describe('sourceTreeRoot', () => {
    it('holds no file the checkout lacks', () => {
      // ARRANGE
      const assets = treeAssets(sourceTreeRoot());
      const missing = 'packages/host/missing.ts' as AssetId;
      // ACT
      const read = () => assets.text(missing);
      // ASSERT
      expect(read).toThrow(missing);
    });
  });
});

describe('edge cases', () => {
  describe('sourceTreeRoot', () => {
    it('is a normalized absolute path', () => {
      // ARRANGE
      const root = sourceTreeRoot();
      // ACT
      const actual = [root.startsWith('/'), root.includes('..')];
      // ASSERT
      expect(actual).toEqual([true, false]);
    });
  });
});
