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

const lintConfig = (...rules: string[]): Record<string, string> => ({
  '/project/.oxlintrc.json': JSON.stringify({ rules: Object.fromEntries(rules.map((rule) => [rule, 'error'])) }),
});

describe('success cases', () => {
  it('says nothing when .oxlintrc.json names each code rule of the chosen packs', async () => {
    // ARRANGE
    const files = lintConfig('hancrafted/no-comments', 'hancrafted/layout', 'hancrafted/names');
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([[[]], [['--check']]])('names the code rules that no config switches on, with %j', async (flags) => {
    // ARRANGE
    const files = lintConfig('hancrafted/no-comments', 'hancrafted/names');
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod', ...flags);
    // ASSERT
    expect(actual).toEqual([
      "note: .oxlintrc.json does not name hancrafted/layout of the pack hmod, so nothing checks it. Run 'hancrafted update', or add it yourself.",
    ]);
  });
});

describe('edge cases', () => {
  it('says nothing when the sync refuses to run', async () => {
    // ARRANGE
    const files = { ...lintConfig(), '/project/.archgate/adrs/HMOD-001-any.md': adr('HMOD-001') };
    // ACT
    const actual = await notesOf(files);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('says nothing in a project without oxlint', async () => {
    // ARRANGE
    const files = {};
    // ACT
    const actual = await notesOf(files, '--pack', 'hmod');
    // ASSERT
    expect(actual).toEqual([]);
  });
});
