import { describe, expect, it } from 'vitest';

import { read, run, startEachTestInEmptyFolder } from './testing/greenfield-project.impure.ts';

startEachTestInEmptyFolder();

const CORE_RULES = [
  'hancrafted/no-comments',
  'hancrafted/pointer-targets',
  'hancrafted/suite-three-blocks',
  'hancrafted/test-body-aaa',
  'hancrafted/test-determinism',
  'hancrafted/unit-suffix-in-full',
];
const MODULE_RULES = [
  'hancrafted/hmod-file-names',
  'hancrafted/hmod-source-layout',
  'hancrafted/hmod-types-placement',
  'hancrafted/pure-no-ambient-reads',
];

interface OxlintConfig {
  readonly jsPlugins?: readonly string[];
  readonly settings?: { readonly hancrafted: { readonly packageFolders: readonly string[] } };
  readonly rules: Readonly<Record<string, unknown>>;
}

const config = (): OxlintConfig => JSON.parse(read('.oxlintrc.json')) as OxlintConfig;

const pluginRules = (): string[] =>
  Object.keys(config().rules)
    .filter((rule) => rule.startsWith('hancrafted/'))
    .toSorted();

const withPacks = (packs: string[]) => run({ integrations: ['archgate', 'oxlint'], archgate: { packs } });

describe('success cases', () => {
  it('switches the code rules of the core pack on, from the plugin that the packs install', async () => {
    // ARRANGE
    const entry = './.archgate/oxlint-plugin/index.ts';
    // ACT
    await withPacks([]);
    // ASSERT
    expect(pluginRules()).toEqual(CORE_RULES);
    expect(config().jsPlugins).toEqual([entry]);
    expect(config().settings).toBeUndefined();
    expect(read(entry)).toContain("meta: { name: 'hancrafted' }");
  });

  it('adds the module rules and their Package folders with the pack hmod', async () => {
    // ARRANGE
    const expected = [...CORE_RULES, ...MODULE_RULES].toSorted();
    // ACT
    await withPacks(['hmod']);
    // ASSERT
    expect(pluginRules()).toEqual(expected);
    expect(config().settings?.hancrafted.packageFolders).toEqual(['src/packages/*']);
  });
});

describe('failure cases', () => {
  it('names no plugin in a project without the ADRs, which install it', async () => {
    // ARRANGE
    const withoutArchgate = { integrations: ['oxlint' as const] };
    // ACT
    await run(withoutArchgate, {});
    // ASSERT
    expect(config().jsPlugins).toBeUndefined();
    expect(pluginRules()).toEqual([]);
  });
});

describe('edge cases', () => {
  it('names the Package folders in settings only for a pack that reads them', async () => {
    // ARRANGE
    const packs = ['hdoc'];
    // ACT
    await withPacks(packs);
    // ASSERT
    expect(config().settings).toBeUndefined();
  });
});
