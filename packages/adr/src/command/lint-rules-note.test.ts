import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';

const ROOT = 'packages/adr/packs';
const adr = (id: string): string => `---\ntype: adr\nid: ${id}\ntitle: 'Any'\npaths: []\n---\n\n# Any\n`;
const ASSETS = {
  [`${ROOT}/packs.json`]: JSON.stringify({
    domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
    packs: [
      { id: 'core', label: 'Core', optional: false, adrs: ['HADR-001'], lintRules: ['no-comments'] },
      { id: 'hmod', label: 'Modules', optional: true, adrs: ['HMOD-001'], lintRules: ['layout', 'names'] },
    ],
    history: ['HADR-001-any', 'HMOD-001-any'],
    supportingFiles: [],
  }),
  [`${ROOT}/adrs/HADR-001-any.md`]: adr('HADR-001'),
  [`${ROOT}/adrs/HMOD-001-any.md`]: adr('HMOD-001'),
};

async function notesOf(files: Readonly<Record<string, string>>, ...argv: string[]): Promise<string[]> {
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: () => undefined, readStdin: async () => '' };
  const ports = memoryPorts({ assets: ASSETS, files: { '/project/.git': 'gitdir: elsewhere', ...files } });
  await createAdrCommand(ports).run(['sync', ...argv], io, '/project' as AbsolutePath);
  return out.split('\n').filter((line) => line.startsWith('note: '));
}

const ALL = ['hancrafted/no-comments', 'hancrafted/layout', 'hancrafted/names'];
const PLUGIN = '"jsPlugins": ["./.archgate/oxlint-plugin/index.ts"]';
const LOADED = ['./.archgate/oxlint-plugin/index.ts'];
const switchedOn = (rules: readonly string[], severity: unknown = 'error') =>
  Object.fromEntries(rules.map((rule) => [rule, severity]));
const rulesText = (rules: readonly string[]): string =>
  `"rules": { ${rules.map((rule) => `"${rule}": "error"`).join(', ')} }`;
const configAt = (name: string, config: unknown): Record<string, string> => ({
  [`/project/${name}`]: typeof config === 'string' ? config : JSON.stringify(config),
});
const lintConfig = (config: unknown): Record<string, string> => configAt('.oxlintrc.json', config);

describe('success cases', () => {
  it.each([
    ['in rules', lintConfig({ rules: switchedOn(ALL) })],
    ['as a warning with options', lintConfig({ rules: switchedOn(ALL, ['warn', {}]) })],
    ['as a number', lintConfig({ rules: switchedOn(ALL, 2) })],
    ['in an override', lintConfig({ overrides: [{ files: ['src/**'], rules: switchedOn(ALL) }] })],
    ['between comments', lintConfig(`{\n  // why\n  "rules": ${JSON.stringify(switchedOn(ALL))}, /* "x" */\n}\n`)],
    ['in .oxlintrc.jsonc', configAt('.oxlintrc.jsonc', { rules: switchedOn(ALL) })],
    [
      'in the last of the configs that it extends',
      {
        ...lintConfig({ extends: ['off.json', 'lint/base.json'] }),
        ...configAt('off.json', { rules: switchedOn(ALL, 'off') }),
        ...configAt('lint/base.json', { extends: ['./more.json'] }),
        ...configAt('lint/more.json', { rules: switchedOn(ALL) }),
      },
    ],
    [
      'in a config it extends',
      { ...lintConfig({ extends: ['./lint/base.json'] }), ...configAt('lint/base.json', { rules: switchedOn(ALL) }) },
    ],
  ])('says nothing when the config switches each code rule of the chosen packs on %s', async (_where, files) => {
    // ARRANGE
    const argv = ['--pack', 'hmod'];
    // ACT
    const actual = await notesOf(files, ...argv);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([[[]], [['--check']]])('names the code rules that no config switches on, with %j', async (flags) => {
    // ARRANGE
    const files = lintConfig({ rules: switchedOn(['hancrafted/no-comments', 'hancrafted/names']) });
    const missing = ['hancrafted/layout'];
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod', ...flags);
    // ASSERT
    expect(actual).toEqual([
      `note: nothing checks hancrafted/layout: .oxlintrc.json does not switch it on. Add ${PLUGIN} and ${rulesText(missing)} to .oxlintrc.json.`,
    ]);
  });

  it.each([
    ['switches off', { jsPlugins: LOADED, rules: switchedOn(ALL, 'off') }],
    ['switches off with options', { jsPlugins: LOADED, rules: switchedOn(ALL, ['allow', {}]) }],
    ['switches off by number', { jsPlugins: LOADED, rules: switchedOn(ALL, 0) }],
    ['names only in a comment', `{ "jsPlugins": ${JSON.stringify(LOADED)} /* "${ALL.join('" "')}" */ }`],
  ])('names the code rules that the config %s', async (_how, config) => {
    // ARRANGE
    const files = lintConfig(config);
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([
      `note: nothing checks ${ALL.join(', ')}: .oxlintrc.json does not switch them on. Add ${rulesText(ALL)} to .oxlintrc.json.`,
    ]);
  });

  it('names every code rule in a project without a config of oxlint', async () => {
    // ARRANGE
    const files = {};
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([
      `note: nothing checks ${ALL.join(', ')}: there is no .oxlintrc.json. Install oxlint and create .oxlintrc.json with ${PLUGIN} and ${rulesText(ALL)}.`,
    ]);
  });

  it.each([
    ['cut off', lintConfig('{ "rules": ')],
    ['a list', lintConfig('[]')],
    ['a folder', configAt('.oxlintrc.json/inside.txt', '')],
  ])('says that it cannot read a config that is %s', async (_how, files) => {
    // ARRANGE
    const argv: string[] = [];
    // ACT
    const actual = await notesOf(files, ...argv);
    // ASSERT
    expect(actual).toEqual([
      'note: .oxlintrc.json is not valid JSON, so nobody knows whether it switches on hancrafted/no-comments. Repair it and run this command again.',
    ]);
  });

  it.each([
    ['jsdocGlobs', { jsdocGlobs: ['src/api/**'] }],
    ['adrExemptions', { adrExemptions: { 'HMOD-001': ['src/old/**'] } }],
    ['jsdocGlobs and adrExemptions', { jsdocGlobs: ['src/api/**'], adrExemptions: { 'HMOD-001': ['src/old/**'] } }],
  ])('says where the content of %s goes', async (keys, config) => {
    // ARRANGE
    const files = {
      ...lintConfig({ rules: switchedOn(ALL) }),
      ...configAt('harness.config.json', { adrPacks: [], ...config }),
    };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([
      `note: no code rule reads ${keys} of harness.config.json any more. In .oxlintrc.json, settings.hancrafted.publicApiFiles takes the globs of jsdocGlobs, and an override takes an exemption.`,
    ]);
  });
});

describe('edge cases', () => {
  it('says nothing when the sync refuses to run', async () => {
    // ARRANGE
    const files = { ...lintConfig({}), '/project/.archgate/adrs/HMOD-001-any.md': adr('HMOD-001') };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('says nothing about empty exemptions, which init writes', async () => {
    // ARRANGE
    const files = {
      ...lintConfig({ rules: switchedOn(ALL) }),
      ...configAt('harness.config.json', { adrPacks: [], jsdocGlobs: [], adrExemptions: {} }),
    };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('takes the severity of the config over one that it extends, also when two configs extend each other', async () => {
    // ARRANGE
    const files = {
      ...lintConfig({ extends: ['base.json'], jsPlugins: LOADED, rules: switchedOn(ALL, 'off') }),
      ...configAt('base.json', { extends: ['.oxlintrc.json'], rules: switchedOn(ALL) }),
    };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([
      'note: nothing checks hancrafted/no-comments: .oxlintrc.json does not switch it on. Add "rules": { "hancrafted/no-comments": "error" } to .oxlintrc.json.',
    ]);
  });
});
