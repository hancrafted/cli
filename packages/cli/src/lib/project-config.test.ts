import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SECTIONS } from './compose.impure.ts';
import { readCallConfig } from './project-config.impure.ts';

const cwd = '/project' as AbsolutePath;
const RULES = 'markdown: { frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] } }\n';

const fsWith = (files: Readonly<Record<string, string>>) => memoryPorts({ files }).fs;

const markdownCall = (files: Readonly<Record<string, string>>, named?: string) =>
  readCallConfig({ fs: fsWith(files), cwd, command: 'markdown', named }, SECTIONS);

describe('success cases', () => {
  it('hands markdown its section of the config', async () => {
    // ARRANGE
    const files = { '/project/hancrafted.config.yaml': RULES };
    // ACT
    const actual = await markdownCall(files);
    // ASSERT
    expect(actual.markdown).toEqual({
      file: 'hancrafted.config.yaml',
      settings: expect.objectContaining({ sectionFor: expect.any(Function) }),
      faults: [],
      lines: [],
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
});

describe('failure cases', () => {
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
  it('hands out the text that it checked, also when the file changes at once', async () => {
    // ARRANGE
    const texts = ['adr: { packs: [hmod] }', 'adr: ['];
    const fs = { ...fsWith({}), read: () => ({ kind: 'text' as const, text: texts.shift() ?? '' }) };
    // ACT
    const actual = await readCallConfig({ fs, cwd, command: 'adr', named: 'shop.yaml' }, SECTIONS);
    // ASSERT
    expect([actual.adr?.packs, actual.configText.text]).toEqual([['hmod'], 'adr: { packs: [hmod] }']);
  });

  it('lets only init go on beside an old file, because init is the way out', async () => {
    // ARRANGE
    const fs = fsWith({ '/project/harness.config.json': '{ "adrPacks": ["hmod"] }' });
    const commands = ['init', 'update', 'verify', 'markdown'];
    // ACT
    const actual = await Promise.all(
      commands.map((command) => readCallConfig({ fs, cwd, command, named: undefined }, SECTIONS)),
    );
    // ASSERT
    expect(actual.map(({ refusal }) => refusal.length)).toEqual([0, 1, 1, 1]);
    expect(actual[0].init?.packs).toBeUndefined();
  });

  it('gives defaults for a missing config only when the call may create exactly that file', async () => {
    // ARRANGE
    const fs = fsWith({ '/project/shop/harness.config.json': '{}', '/project/hancrafted.config.yaml': 'wrong: 1' });
    const creatable = '/project/shop/hancrafted.config.yaml' as AbsolutePath;
    const names = ['shop/hancrafted.config.yaml', 'shop/other.yaml'];
    // ACT
    const actual = await Promise.all(
      names.map((named) => readCallConfig({ fs, cwd, command: 'init', named, creatable }, SECTIONS)),
    );
    // ASSERT
    expect(actual.map(({ refusal }) => refusal)).toEqual([[], ['shop/other.yaml:1: does not exist']]);
    expect(actual[0].configText).toEqual({ file: names[0], path: creatable, text: undefined });
  });

  it('reads the config that the call may create when it exists already', async () => {
    // ARRANGE
    const creatable = '/project/hancrafted.config.yaml' as AbsolutePath;
    const fs = fsWith({ [creatable]: 'wrong: 1' });
    // ACT
    const actual = await readCallConfig({ fs, cwd, command: 'init', named: creatable, creatable }, SECTIONS);
    // ASSERT
    expect(actual.refusal).toHaveLength(1);
  });

  it('hands markdown no settings when no config has its section', async () => {
    // ARRANGE
    const files = { '/project/hancrafted.config.yaml': 'project: { baseBranch: main }' };
    // ACT
    const actual = await Promise.all([markdownCall(files), markdownCall({})]);
    // ASSERT
    expect(actual.map(({ markdown, refusal }) => [markdown?.settings, refusal])).toEqual([
      [undefined, []],
      [undefined, []],
    ]);
  });

  it('leaves a missing config to markdown, which answers it itself', async () => {
    // ARRANGE
    const missing = 'none.yaml';
    // ACT
    const actual = await markdownCall({}, missing);
    // ASSERT
    expect(actual).toMatchObject({
      markdown: { faults: [{ code: 'CONFIG_NOT_FOUND', location: missing }], lines: [] },
      refusal: [],
    });
  });
});
