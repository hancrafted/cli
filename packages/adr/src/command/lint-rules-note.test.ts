import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';

const ROOT = 'packages/adr/packs';
const adr = (id: string): string => `---\ntype: adr\nid: ${id}\ntitle: 'Any'\npaths: []\n---\n\n# Any\n`;
const ASSETS = {
  [`${ROOT}/packs.json`]: JSON.stringify({
    domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
    packs: [
      {
        id: 'core',
        label: 'Core',
        optional: false,
        adrs: ['HADR-001', 'HADR-002'],
        lintRules: { 'no-comments': 'HADR-001' },
      },
      {
        id: 'hmod',
        label: 'Modules',
        optional: true,
        adrs: ['HMOD-001'],
        lintRules: { layout: 'HMOD-001', names: 'HMOD-001' },
      },
    ],
    history: ['HADR-001-any', 'HADR-002-any', 'HMOD-001-any'],
    supportingFiles: [],
  }),
  [`${ROOT}/adrs/HADR-001-any.md`]: adr('HADR-001'),
  [`${ROOT}/adrs/HADR-002-any.md`]: adr('HADR-002'),
  [`${ROOT}/adrs/HMOD-001-any.md`]: adr('HMOD-001'),
};

async function notesOf(files: Readonly<Record<string, string>>, ...argv: string[]): Promise<string[]> {
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: () => undefined, readStdin: async () => '' };
  const ports = memoryPorts({ assets: ASSETS, files: { '/project/.git': 'gitdir: elsewhere', ...files } });
  await createAdrCommand(ports).run(['sync', ...argv], io, placeAt('/project' as AbsolutePath));
  return out
    .split(/^(?=note: )/m)
    .filter((part) => part.startsWith('note: '))
    .map((note) => note.trimEnd());
}

const ALL = ['hancrafted/no-comments', 'hancrafted/layout', 'hancrafted/names'];
const LOADED = ['./.archgate/oxlint-plugin/index.ts'];
const switchedOn = (rules: readonly string[], severity: unknown = 'error') =>
  Object.fromEntries(rules.map((rule) => [rule, severity]));
const SWITCH_ON = 'To switch them on, add these entries to';
const MERGE = 'Where a key is there already, add to its value; where a rule is there already, replace its value:';
const IGNORED = ['.archgate/**'];
const blockOf = (entries: unknown): string => JSON.stringify(entries, null, 2);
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
      `note: nothing checks hancrafted/layout: .oxlintrc.json does not switch them on. ${SWITCH_ON} .oxlintrc.json. ${MERGE}\n${blockOf({ jsPlugins: LOADED, ignorePatterns: IGNORED, rules: switchedOn(missing) })}`,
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
      `note: nothing checks ${ALL.join(', ')}: .oxlintrc.json does not switch them on. ${SWITCH_ON} .oxlintrc.json. ${MERGE}\n${blockOf({ ignorePatterns: IGNORED, rules: switchedOn(ALL) })}`,
    ]);
  });

  it('names every code rule in a project without a config of oxlint', async () => {
    // ARRANGE
    const files = {};
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([
      `note: nothing checks ${ALL.join(', ')}: there is no config of oxlint. Install oxlint and create .oxlintrc.json with this text:\n${blockOf({ jsPlugins: LOADED, ignorePatterns: IGNORED, rules: switchedOn(ALL) })}`,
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
      'note: .oxlintrc.json is not valid JSON, so nobody knows which code rules it switches on. Repair it and run this command again.',
    ]);
  });

  it.each([
    ['cannot see in the text', "import base from './base.ts';\nexport default base;\n"],
    ['sees only in a comment', `export default { /* ${blockOf(switchedOn(ALL))} */ };\n`],
    ['sees switched off', `export default { rules: ${blockOf(switchedOn(ALL, 'off'))} };\n`],
  ])('says that it does not run a script when it %s what the script switches on', async (_what, text) => {
    // ARRANGE
    const files = configAt('oxlint.config.ts', text);
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([
      `note: hancrafted does not run oxlint.config.ts, and the text of this file does not switch on ${ALL.join(', ')}. If no other file does, add these entries to oxlint.config.ts, in the object that it exports. ${MERGE}\n${blockOf({ jsPlugins: LOADED, ignorePatterns: IGNORED, rules: switchedOn(ALL) })}`,
    ]);
  });

  it('names the object "lint" of a config of Vite+, which oxlint then reads', async () => {
    // ARRANGE
    const files = configAt(
      'vite.config.ts',
      "import { defineConfig } from 'vite-plus';\nexport default defineConfig({});\n",
    );
    // ACT
    const [note] = await notesOf(files);
    // ASSERT
    expect(note).toContain('add these entries to vite.config.ts, in its object "lint". ');
  });

  it('names the Package folders when the project has its own', async () => {
    // ARRANGE
    const packageGlob = ['packages/*/src', 'tooling/*/src'];
    const files = configAt('harness.config.json', { adrPacks: ['hmod'], packageGlob });
    // ACT
    const [note] = await notesOf(files);
    // ASSERT
    expect(note).toContain(`"packageFolders": [\n        "packages/*/src",\n        "tooling/*/src"\n      ]`);
  });

  it.each([
    ['sourceGlobs', { sourceGlobs: ['lib/**'] }, { settings: { hancrafted: { governedFiles: ['lib/**'] } } }],
    ['jsdocGlobs', { jsdocGlobs: ['api/**'] }, { settings: { hancrafted: { publicApiFiles: ['api/**'] } } }],
    [
      'adrExemptions.HMOD-001',
      { adrExemptions: { 'HMOD-001': ['old/**'] } },
      {
        overrides: [{ files: ['old/**'], rules: switchedOn(['hancrafted/layout', 'hancrafted/names'], 'off') }],
      },
    ],
  ])('says where the content of %s goes', async (key, config, entries) => {
    // ARRANGE
    const files = {
      ...lintConfig({ rules: switchedOn(ALL) }),
      ...configAt('harness.config.json', { adrPacks: ['hmod'], ...config }),
    };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([
      `note: no rule reads ${key} of harness.config.json any more. To keep the effect, add these entries to .oxlintrc.json. ${MERGE}\n${blockOf(entries)}\nThen delete ${key} from harness.config.json.`,
    ]);
  });

  it('says that nothing replaces an exemption from an ADR without a code rule', async () => {
    // ARRANGE
    const files = {
      ...lintConfig({ rules: switchedOn(ALL) }),
      ...configAt('harness.config.json', { adrPacks: [], adrExemptions: { 'HADR-002': ['old/**'] } }),
    };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([
      'note: no rule reads adrExemptions.HADR-002 of harness.config.json any more. Nothing replaces adrExemptions.HADR-002. Delete adrExemptions.HADR-002 from harness.config.json.',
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

  it.each([
    ['the values that init writes', { sourceGlobs: ['src/**/*.ts'], jsdocGlobs: [], adrExemptions: {} }],
    ['an exemption from an ADR of the project', { adrExemptions: { 'OWN-001': ['old/**'] } }],
    ['an exemption without files', { adrExemptions: { 'HADR-001': [] } }],
  ])('says nothing about %s', async (_what, config) => {
    // ARRANGE
    const files = {
      ...lintConfig({ rules: switchedOn(ALL) }),
      ...configAt('harness.config.json', { adrPacks: [], ...config }),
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
      `note: nothing checks hancrafted/no-comments: .oxlintrc.json does not switch them on. ${SWITCH_ON} .oxlintrc.json. ${MERGE}\n${blockOf({ ignorePatterns: IGNORED, rules: switchedOn(['hancrafted/no-comments']) })}`,
    ]);
  });
});
