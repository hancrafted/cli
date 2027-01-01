import { sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

import plugin from '../../packs/oxlint-plugin/index.ts';
import { readCatalog } from './catalog.impure.ts';
import type { CatalogFile } from './catalog.types.ts';

const PLUGIN_FOLDER = 'packages/adr/packs/';
const COMPLIANCE_OF_THE_PLUGIN = /^.*\(plugin for oxlint, error\).*$/gm;
const RETIRED_KEYS = ['sourceGlobs', 'packageGlob', 'jsdocGlobs', 'adrExemptions'];
const IMPORTED = / from '([^']+)';$/gm;
const QUOTED = /`([\w-]+)`/g;

const assets = treeAssets(sourceTreeRoot());
const { manifest, adrs, supportingFiles } = readCatalog(assets);

const rulesNamedIn = ({ text }: CatalogFile): string[] =>
  [...text.matchAll(COMPLIANCE_OF_THE_PLUGIN)]
    .flatMap(([line]) => [...line.matchAll(QUOTED)].map(([, name]) => name))
    .filter((name) => Object.hasOwn(plugin.rules, name));

describe('success cases', () => {
  it('switches each rule of the plugin on in exactly one pack', () => {
    // ARRANGE
    const expected = Object.keys(plugin.rules).toSorted();
    // ACT
    const actual = manifest.packs.flatMap(({ lintRules }) => Object.keys(lintRules)).toSorted();
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('names for each rule the ADR that describes it', () => {
    // ARRANGE
    const expected = Object.assign({}, ...manifest.packs.map(({ lintRules }) => lintRules));
    // ACT
    const actual = adrs.flatMap(({ id, files }) =>
      files
        .filter(({ path }) => path.endsWith('.md'))
        .flatMap(rulesNamedIn)
        .map((rule) => [rule, id]),
    );
    // ASSERT
    expect(actual).toHaveLength(Object.keys(expected).length);
    expect(Object.fromEntries(actual)).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('ships every file in the folder of the plugin', () => {
    // ARRANGE
    const expected = assets.list(`${PLUGIN_FOLDER}oxlint-plugin/`).map((id) => id.slice(PLUGIN_FOLDER.length));
    // ACT
    const actual = supportingFiles.map(({ path }) => path).filter((path) => path.startsWith('oxlint-plugin/'));
    // ASSERT
    expect(actual).toContain('oxlint-plugin/index.ts');
    expect(actual.toSorted()).toEqual(expected.toSorted());
  });
});

describe('edge cases', () => {
  it('leaves no archgate rule that the plugin replaces, and none that reads a file list for a code rule', () => {
    // ARRANGE
    const rulesFiles = adrs.flatMap(({ files }) => files.filter(({ path }) => path.endsWith('.rules.ts')));
    const replaced = [...Object.keys(plugin.rules).map((rule) => `'${rule}'`), ...RETIRED_KEYS];
    // ACT
    const actual = rulesFiles.filter(({ text }) => replaced.some((name) => text.includes(name)));
    // ASSERT
    expect(rulesFiles.length).toBeGreaterThan(0);
    expect(actual.map(({ path }) => path)).toEqual([]);
  });

  it('imports only files of the plugin and Node builtins, so it runs in a project without this repository', () => {
    // ARRANGE
    const files = supportingFiles.filter(({ path }) => path.startsWith('oxlint-plugin/'));
    const listed = new Set(files.map(({ path }) => path.replace('oxlint-plugin/', './')));
    // ACT
    const imported = files.flatMap(({ text }) => [...text.matchAll(IMPORTED)].map(([, target]) => target));
    // ASSERT
    expect(imported.length).toBeGreaterThan(0);
    expect(imported.filter((target) => !listed.has(target) && !target.startsWith('node:'))).toEqual([]);
  });
});
