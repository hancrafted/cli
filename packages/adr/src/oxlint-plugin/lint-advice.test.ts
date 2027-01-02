import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { settingsWith } from '../command/settings.testing.ts';
import { createAdrCommand } from '../index.ts';
import { AdvisedProject } from './advised-project.testing.ts';

const REPOSITORY = sourceTreeRoot();
const CONFIG_NAMES = ['.oxlintrc.json', '.oxlintrc.jsonc', 'oxlint.config.ts', 'oxlint.config.mts'];
const FAULT = '// a remark in prose\nexport const fault = 1;\n';
const SUITE = ['success', 'failure', 'edge'].map((kind) => `describe('${kind} cases', () => {});\n`).join('');
const PACKAGE_JSON = '{ "type": "module" }\n';
const SOURCES = {
  'package.json': PACKAGE_JSON,
  'hancrafted.config.yaml': '',
  'src/clean.ts': 'export const answer = 42;\n',
  'src/clean.test.ts': SUITE,
};
const OWN_KEYS = { ignorePatterns: ['dist/**'], rules: { 'no-console': 'error' } };
const ALIASED = { jsPlugins: [{ name: 'own', specifier: './.archgate/oxlint-plugin/index.ts' }] };

const json = (config: unknown): string => `${JSON.stringify(config, null, 2)}\n`;
const script = (config: unknown): string => `export default ${JSON.stringify(config, null, 2)};\n`;

const PROJECTS: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ['no config', {}],
  ['a .oxlintrc.json with own keys', { '.oxlintrc.json': json(OWN_KEYS) }],
  ['a .oxlintrc.json that loads the plugin under another name', { '.oxlintrc.json': json(ALIASED) }],
  ['a .oxlintrc.jsonc with comments', { '.oxlintrc.jsonc': `// our rules\n{\n  // why\n${json(OWN_KEYS).slice(2)}` }],
  ['an oxlint.config.ts', { 'oxlint.config.ts': script(OWN_KEYS) }],
  ['an oxlint.config.mts', { 'oxlint.config.mts': script(OWN_KEYS) }],
];

let project: AdvisedProject;

beforeEach(() => {
  project = new AdvisedProject(REPOSITORY, createAdrCommand(nodePorts(treeAssets(REPOSITORY)), settingsWith([])));
});

afterEach(() => project.remove());

describe('success cases', () => {
  it.each(PROJECTS)('gives advice that makes lint work, word for word, in a project with %s', async (_what, config) => {
    // ARRANGE
    project.write({ ...SOURCES, ...config });
    const notes = await project.notesOfSync();
    // ACT
    project.follow(notes);
    const clean = project.lint();
    project.write({ 'src/fault.ts': FAULT });
    const faulty = project.lint();
    const again = await project.notesOfSync();
    // ASSERT
    expect(notes).toHaveLength(1);
    expect(clean).toEqual({ exit: 0, output: '' });
    expect(faulty).toEqual({ exit: 1, output: expect.stringMatching(/^src\/fault\.ts:1:1: .*\n\n1 problem\n$/) });
    expect(project.filesAmong(CONFIG_NAMES)).toHaveLength(1);
    expect(again).toEqual([]);
  });
});

describe('failure cases', () => {
  it('replaces a rule that the config switches off', async () => {
    // ARRANGE
    project.write({ ...SOURCES, '.oxlintrc.json': json({ rules: { 'hancrafted/no-comments': 'off' } }) });
    // ACT
    project.follow(await project.notesOfSync());
    project.write({ 'src/fault.ts': FAULT });
    const { output } = project.lint();
    // ASSERT
    expect(output).toMatch(/^src\/fault\.ts:1:1: .*\n\n1 problem\n$/);
  });
});

describe('edge cases', () => {
  it('sends nobody into a second config: oxlint stops when there are two', async () => {
    // ARRANGE
    project.write({ ...SOURCES, 'oxlint.config.ts': script({}), '.oxlintrc.json': '{}\n' });
    // ACT
    const notes = await project.notesOfSync();
    const { exit, output } = project.lint();
    // ASSERT
    expect(notes).toEqual([expect.stringContaining('there are .oxlintrc.json and oxlint.config.ts.')]);
    expect(exit).toBe(1);
    expect(output).toContain("Both '.oxlintrc.json' and 'oxlint.config.ts' found");
  });
});
