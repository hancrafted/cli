import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath, Assets, AssetId } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';

import { embeddedAssets } from './embedded-assets.impure.ts';
import { memoryPorts } from './memory-ports.impure.ts';
import { treeAssets } from './node-assets.impure.ts';

const FILES: Readonly<Record<string, string>> = {
  'packs/Upper.md': 'upper',
  'packs/a.md': 'alpha é',
  'packs/adrs/b.md': 'bravo',
  'other/c.md': 'charlie',
};
const OUTSIDE_TEXT = 'outside the root';
const HIDDEN_FILE = 'packs/.DS_Store';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function scratch(): AbsolutePath {
  const root = mkdtempSync(join(tmpdir(), 'assets-contract-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root as AbsolutePath;
}

function put(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function treeAdapter(): Assets {
  const parent = scratch();
  const root = join(parent, 'repo') as AbsolutePath;
  for (const [id, text] of Object.entries(FILES)) put(join(root, id), text);
  put(join(root, HIDDEN_FILE), 'junk');
  put(join(parent, 'outside.txt'), OUTSIDE_TEXT);
  return treeAssets(root);
}

function embeddedAdapter(): Assets {
  const root = scratch();
  const table = Object.fromEntries(
    Object.entries(FILES).map(([id, text], index) => {
      const path = join(root, `embedded-${index}.bin`);
      put(path, text);
      return [id, path];
    }),
  );
  return embeddedAssets(table);
}

const adapters: [string, () => Assets][] = [
  ['tree', treeAdapter],
  ['embedded', embeddedAdapter],
  ['memory', () => memoryPorts({ assets: FILES }).assets],
];

describe('success cases', () => {
  describe.each(adapters)('%s assets', (_name, make) => {
    it('reads an asset as utf8 text by its id', () => {
      // ARRANGE
      const assets = make();
      const id = 'packs/a.md' as AssetId;
      // ACT
      const actual = assets.text(id);
      // ASSERT
      expect(actual).toBe(FILES['packs/a.md']);
    });

    it('lists the ids under a prefix, nested ones included, in code point order', () => {
      // ARRANGE
      const assets = make();
      const expected = ['packs/Upper.md', 'packs/a.md', 'packs/adrs/b.md'];
      // ACT
      const actual = assets.list('packs/');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe.each(adapters)('%s assets', (_name, make) => {
    it('throws on an id that no asset has, naming the id', () => {
      // ARRANGE
      const assets = make();
      const missing = 'packs/missing.md' as AssetId;
      // ACT
      const read = () => assets.text(missing);
      // ASSERT
      expect(read).toThrow(missing);
    });

    it('throws on an id that climbs out of the asset root', () => {
      // ARRANGE
      const assets = make();
      const climbing = '../outside.txt' as AssetId;
      // ACT
      const read = () => assets.text(climbing);
      // ASSERT
      expect(read).toThrow(climbing);
    });

    it('throws on an id that is a folder, not a file', () => {
      // ARRANGE
      const assets = make();
      const folder = 'packs/adrs' as AssetId;
      // ACT
      const read = () => assets.text(folder);
      // ASSERT
      expect(read).toThrow(folder);
    });
  });
});

describe('edge cases', () => {
  describe.each(adapters)('%s assets', (_name, make) => {
    it('lists nothing under a prefix that no asset has', () => {
      // ARRANGE
      const assets = make();
      // ACT
      const actual = assets.list('nothing/');
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('matches a prefix inside a file name, not only a folder', () => {
      // ARRANGE
      const assets = make();
      const expected = ['packs/a.md', 'packs/adrs/b.md'];
      // ACT
      const actual = assets.list('packs/a');
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('lists every asset under the empty prefix, without a hidden file', () => {
      // ARRANGE
      const assets = make();
      const expected = Object.keys(FILES).sort();
      // ACT
      const actual = assets.list('');
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
