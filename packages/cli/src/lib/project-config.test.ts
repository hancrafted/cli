import { join } from 'node:path';

import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SECTIONS } from './compose.impure.ts';
import { olderSections, readCallConfig } from './project-config.impure.ts';

const cwd = '/project' as AbsolutePath;
const RULES = 'markdown: { frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] } }\n';

const readerAt = (fs: Fs, folder: AbsolutePath) => async (file: string) => fs.read(join(folder, file) as AbsolutePath);

const fsWith = (files: Readonly<Record<string, string>>) => memoryPorts({ files }).fs;

const markdownCall = (files: Readonly<Record<string, string>>, named?: string) =>
  readCallConfig({ fs: fsWith(files), cwd, command: 'markdown', named }, SECTIONS);

async function packsWith(files: Readonly<Record<string, string>>) {
  const { adr, refusal } = await readCallConfig({ fs: fsWith(files), cwd, command: 'adr', named: undefined }, SECTIONS);
  return adr?.packs ?? refusal;
}

describe('success cases', () => {
  it('hands markdown its section of the config', async () => {
    // ARRANGE
    const files = { '/project/hancrafted.config.yaml': RULES };
    // ACT
    const actual = await markdownCall(files);
    // ASSERT
    const rules = [{ ruleId: 'page', intent: 'A page', fileNames: ['a.md'] }];
    expect(actual.markdown).toEqual({
      file: 'hancrafted.config.yaml',
      section: { frontmatter: { rules } },
      faults: [],
    });
  });

  it('hands on the text of the file that the call names, for a command that edits it', async () => {
    // ARRANGE
    const files = { '/project/shop.yaml': 'adr: { packs: [hmod] }', '/project/hancrafted.config.yaml': '' };
    // ACT
    const actual = await readCallConfig({ fs: fsWith(files), cwd, command: 'adr', named: 'shop.yaml' }, SECTIONS);
    // ASSERT
    expect([actual.adr, actual.configText]).toEqual([
      { packs: ['hmod'] },
      { file: 'shop.yaml', path: '/project/shop.yaml', text: 'adr: { packs: [hmod] }' },
    ]);
  });

  it('takes a section from the old file when the new one has none', async () => {
    // ARRANGE
    const old = { '/project/harness.config.json': '{ "adrPacks": ["old"] }' };
    const configs = ['project: { baseBranch: main }', 'adr: { packs: [new] }'];
    // ACT
    const actual = await Promise.all([
      packsWith(old),
      ...configs.map((config) => packsWith({ ...old, '/project/hancrafted.config.yaml': config })),
    ]);
    // ASSERT
    expect(actual).toEqual([['old'], ['old'], ['new']]);
  });

  it('finds each section of this repository that the old file still sets', async () => {
    // ARRANGE
    const sections = ['hancraftedVersion', 'project', 'adr', 'init', 'slots', 'verify', 'evals', 'markdown'];
    // ACT
    const actual = await olderSections(readerAt(nodePorts().fs, sourceTreeRoot()), sections);
    // ASSERT
    expect(Object.keys(actual.values)).toEqual(['hancraftedVersion', 'init']);
  });
});

describe('failure cases', () => {
  it('names the old file when a value from it is wrong', async () => {
    // ARRANGE
    const files = { '/project/harness.config.json': '{ "adrPacks": 3 }' };
    // ACT
    const actual = await packsWith(files);
    // ASSERT
    expect(actual).toEqual([expect.stringMatching(/^harness\.config\.json:1: adr\.packs /)]);
  });

  it('hands markdown each fault with the key that holds it', async () => {
    // ARRANGE
    const files = { '/project/shop.yaml': 'markdown: { frontmatter: { rules: 3 } }' };
    // ACT
    const actual = await markdownCall(files, 'shop.yaml');
    // ASSERT
    expect(actual.markdown?.faults).toEqual([{ code: 'CONFIG_INVALID_VALUE', location: 'markdown.frontmatter.rules' }]);
    expect(actual.refusal).toHaveLength(1);
  });
});

describe('edge cases', () => {
  it('hands markdown nothing for a named file in the old form, or when no config has its section', async () => {
    // ARRANGE
    const files = {
      '/project/old.yaml': 'frontmatter: { rules: [] }',
      '/project/hancrafted.config.yaml': 'project: { baseBranch: main }',
    };
    // ACT
    const actual = await Promise.all([markdownCall(files, 'old.yaml'), markdownCall(files), markdownCall({})]);
    // ASSERT
    expect(actual.map(({ markdown, refusal }) => [markdown, refusal])).toEqual(
      Array.from({ length: 3 }, () => [undefined, []]),
    );
  });

  it('reads an old file that is no JSON as no settings', async () => {
    // ARRANGE
    const fs = fsWith({ '/project/harness.config.json': '{' });
    // ACT
    const actual = await olderSections(readerAt(fs, cwd), ['adr']);
    // ASSERT
    expect(actual.values).toEqual({});
  });
});
