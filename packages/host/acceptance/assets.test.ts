import { join } from 'node:path';
import { embeddedAssets, nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AssetId, Assets } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const FILES = {
  'packs/Upper.md': 'upper',
  'packs/a.md': 'alpha é\r\n',
  'packs/adrs/b.md': 'bravo',
  'other/c.md': 'charlie',
};

function fromTree(): Assets {
  const folder = temporaryFolder();
  const root = join(folder, 'root') as AbsolutePath;
  writeFiles(root, { ...FILES, 'packs/.hidden': 'hidden' });
  writeFiles(folder, { 'outside.md': 'outside' });
  return nodePorts(treeAssets(root)).assets;
}

function fromEmbeddedTable(): Assets {
  const folder = temporaryFolder();
  const table = Object.entries(FILES).map(([id, text], index) => ({ id, text, file: `embedded-${index}.bin` }));
  writeFiles(folder, Object.fromEntries(table.map(({ file, text }) => [file, text])));
  return nodePorts(embeddedAssets(Object.fromEntries(table.map(({ id, file }) => [id, join(folder, file)])))).assets;
}

const ADAPTERS: readonly (readonly [string, () => Assets])[] = [
  ['tree', fromTree],
  ['embedded', fromEmbeddedTable],
  ['memory', () => memoryPorts({ assets: FILES }).assets],
];

describe('success cases', () => {
  describe.each(ADAPTERS)('%s assets', (_name, make) => {
    it('reads the text of an asset unchanged', () => {
      // ARRANGE
      const assets = make();
      const expected = 'alpha é\r\n';

      // ACT
      const text = assets.text('packs/a.md' as AssetId);

      // ASSERT
      expect(text).toBe(expected);
    });

    it('lists the ids below a folder in a fixed order, capital letters first', () => {
      // ARRANGE
      const assets = make();
      const expected = ['packs/Upper.md', 'packs/a.md', 'packs/adrs/b.md'];

      // ACT
      const ids = assets.list('packs/');

      // ASSERT
      expect(ids).toEqual(expected);
    });
  });

  describe('source tree', () => {
    it('is the folder of this repository', () => {
      // ARRANGE
      const assets = treeAssets(sourceTreeRoot());

      // ACT
      const manifest: unknown = JSON.parse(assets.text('packages/host/package.json' as AssetId));

      // ASSERT
      expect(manifest).toMatchObject({ name: '@hancrafted/host' });
    });
  });
});

describe('failure cases', () => {
  describe.each(ADAPTERS)('%s assets', (_name, make) => {
    it.each(['packs/missing.md', '../outside.md', 'packs/adrs', 'toString'])('refuses %s and names it', (id) => {
      // ARRANGE
      const assets = make();

      // ACT
      const read = () => assets.text(id as AssetId);

      // ASSERT
      expect(read).toThrow(id);
    });
  });
});

describe('edge cases', () => {
  describe.each(ADAPTERS)('%s assets', (_name, make) => {
    it('lists everything but hidden files for an empty prefix, and nothing for an unknown one', () => {
      // ARRANGE
      const assets = make();
      const expected = ['other/c.md', 'packs/Upper.md', 'packs/a.md', 'packs/adrs/b.md'];

      // ACT
      const ids = [assets.list(''), assets.list('unknown/')];

      // ASSERT
      expect(ids).toEqual([expected, []]);
    });

    it('takes a prefix that ends inside a name', () => {
      // ARRANGE
      const assets = make();
      const expected = ['packs/a.md', 'packs/adrs/b.md'];

      // ACT
      const ids = assets.list('packs/a');

      // ASSERT
      expect(ids).toEqual(expected);
    });
  });
});
