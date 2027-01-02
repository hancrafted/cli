import { type ConfigSection, createConfig } from '@hancrafted/config';
import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { olderSections, readCallConfig } from './project-config.impure.ts';

const cwd = '/project' as AbsolutePath;
const RULES = 'markdown: { frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] } }\n';

const OLD_RULES = 'frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] }\n';

const ADR: ConfigSection<'adr', readonly string[]> = {
  name: 'adr',
  defaults: { packs: [] },
  check: (merged, shape) => {
    const adr = shape.record(merged, [], ['packs']);
    const packs = shape.list(adr.value.packs, ['packs'], (pack, key) => shape.text(pack, key));
    return { value: packs.value, faults: [...adr.faults, ...packs.faults] };
  },
};

const fsWith = (files: Readonly<Record<string, string>>) => memoryPorts({ files }).fs;

const markdownCall = (files: Readonly<Record<string, string>>, named?: string) =>
  readCallConfig({ fs: fsWith(files), cwd, command: 'markdown', named });

async function packsWith(files: Readonly<Record<string, string>>) {
  const fs = fsWith(files);
  const readAt = async (path: string) => fs.read(`/project/${path}` as AbsolutePath);
  const reading = await createConfig([ADR]).read(undefined, readAt, olderSections(fs, cwd, ['adr']));
  return reading.kind === 'resolved' ? reading.value.adr : reading.lines;
}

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

  it('finds each section of this repository that the old file still sets', () => {
    // ARRANGE
    const sections = ['hancraftedVersion', 'project', 'adr', 'init', 'slots', 'verify', 'evals', 'markdown'];
    // ACT
    const actual = olderSections(nodePorts().fs, sourceTreeRoot(), sections);
    // ASSERT
    expect(Object.keys(actual.values)).toEqual(['hancraftedVersion', 'project', 'adr', 'init', 'slots', 'verify']);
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

  it('reads the old markdown config only when the new config has no section for markdown', async () => {
    // ARRANGE
    const old = { '/project/markdown-harness.config.yaml': OLD_RULES };
    const configs = ['project: { baseBranch: main }', RULES, 'markdown: { frontmatter: 3 }'];
    // ACT
    const actual = await Promise.all([
      markdownCall(old),
      ...configs.map((config) => markdownCall({ ...old, '/project/hancrafted.config.yaml': config })),
    ]);
    // ASSERT
    expect(actual.map(({ markdown }) => markdown?.file)).toEqual([
      'markdown-harness.config.yaml',
      'markdown-harness.config.yaml',
      'hancrafted.config.yaml',
      'hancrafted.config.yaml',
    ]);
  });

  it('reads an old file that is no JSON as no settings', () => {
    // ARRANGE
    const fs = fsWith({ '/project/harness.config.json': '{' });
    // ACT
    const actual = olderSections(fs, cwd, ['adr']);
    // ASSERT
    expect(actual.values).toEqual({});
  });
});
