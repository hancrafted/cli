import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';
import { readCatalog } from './catalog.impure.ts';

const CONVENTIONS = 'hdoc';
const root = sourceTreeRoot();
const packages = readdirSync(join(root, 'packages'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const OWN_NAMES = new RegExp(String.raw`packages/(?:${packages.join('|')})\b|@hancrafted/|hancrafted/cli`);

const ownNamesIn = (path: string, text: string): string[] =>
  text.split('\n').flatMap((line, index) => {
    const found = OWN_NAMES.exec(line)?.[0];
    return found === undefined ? [] : [`${path}:${index + 1} names ${found}`];
  });

const conventions = readCatalog(treeAssets(root), { unreleased: true }).adrs.filter((adr) => adr.pack === CONVENTIONS);

describe('success cases', () => {
  it.each(conventions)('$doc and its rules name nothing that belongs to this repository', ({ files }) => {
    // ARRANGE
    const inPacks = files.map(({ path, text }) => ({ path: `packages/adr/packs/${path}`, text }));
    // ACT
    const actual = inPacks.flatMap(({ path, text }) => ownNamesIn(path, text));
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a real package path', 'see packages/slots/docs/', 'a.md:1 names packages/slots'],
    ['the package scope', 'import @hancrafted/kernel', 'a.md:1 names @hancrafted/'],
    ['the repository', 'https://github.com/hancrafted/cli/issues/1', 'a.md:1 names hancrafted/cli'],
  ])('finds %s', (_name, text, expected) => {
    // ARRANGE
    const path = 'a.md';
    // ACT
    const actual = ownNamesIn(path, text);
    // ASSERT
    expect(actual).toEqual([expected]);
  });
});

describe('edge cases', () => {
  it('has conventions to look at, and allows the command name and a made-up package', () => {
    // ARRANGE
    const text = 'run hancrafted markdown index in packages/<domain>/docs/, packages/*/docs/ or packages/shop/docs/';
    // ACT
    const actual = ownNamesIn('a.md', text);
    // ASSERT
    expect(conventions.length).toBeGreaterThan(0);
    expect(actual).toEqual([]);
  });
});
