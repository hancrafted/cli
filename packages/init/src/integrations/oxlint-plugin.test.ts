import { describe, expect, it } from 'vitest';

import type { Facts } from '../detect/facts.types.ts';
import { GREENFIELD } from '../testing.ts';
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

const withPacks = (packs: string[], facts: Partial<Facts> = {}) =>
  run(
    { integrations: ['archgate', 'oxlint'], archgate: { packs } },
    { detect: async () => ({ ...GREENFIELD, ...facts }) },
  );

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

  it.each([
    ['one folder', 'packages/*/src', ['packages/*/src']],
    ['a list of folders', ['apps/web/src', 'libs/*'], ['apps/web/src', 'libs/*']],
  ])('takes the Package folders from a packageGlob with %s', async (_form, packageGlob, expected) => {
    // ARRANGE
    const facts = { packageGlob };
    // ACT
    const { notices } = await withPacks(['hmod'], facts);
    // ASSERT
    expect(config().settings?.hancrafted.packageFolders).toEqual(expected);
    expect(notices).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([[[]], [7], [['src', 7]], ['']])('reports the packageGlob %j, which names no folder', async (packageGlob) => {
    // ARRANGE
    const facts = { packageGlob };
    // ACT
    const { actions } = await withPacks(['hmod'], facts);
    // ASSERT
    const messages = actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : []));
    expect(messages.join()).toContain('set settings.hancrafted.packageFolders');
    expect(config().settings?.hancrafted.packageFolders).toEqual(['src/packages/*']);
  });
});

describe('edge cases', () => {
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
