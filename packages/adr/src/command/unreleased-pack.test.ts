import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Assets, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { planPacks } from '../contract.ts';
import { createAdrCommand, releasedAssets } from '../index.ts';
import { settingsWith } from './settings.testing.ts';

const CWD = '/project' as AbsolutePath;
const ROOT = 'packages/adr/packs';
const HELD_ADR = '.archgate/adrs/EVL-001-draft.md';
const HELD_LINK = '.claude/rules/evl-001-draft.md';

const markdown = (id: string, paths: string): string =>
  `---\ntype: adr\nid: ${id}\ntitle: '${id}'\npaths: ${paths}\n---\n\n# ${id}\n`;

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD', 'harness-eval': 'EVL' },
  packs: [
    { id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001'] },
    { id: 'hmod', label: 'Module ADRs', optional: true, adrs: ['HMOD-001'] },
    { id: 'evl', label: 'Draft ADRs', optional: true, unreleased: true, adrs: ['EVL-001'] },
  ],
  history: ['HADR-001-content', 'HMOD-001-layout'],
  supportingFiles: [],
  seededFiles: [],
};

const assetsOf = (manifest: unknown): Readonly<Record<string, string>> => ({
  [`${ROOT}/packs.json`]: JSON.stringify(manifest),
  [`${ROOT}/adrs/HADR-001-content.md`]: markdown('HADR-001', "['a/**']"),
  [`${ROOT}/adrs/HMOD-001-layout.md`]: markdown('HMOD-001', "['b/**']"),
  [`${ROOT}/adrs/EVL-001-draft.md`]: markdown('EVL-001', "['c/**']"),
});

const ADOPTER = { '/project/.git': 'gitdir: elsewhere' };
const PLANTED = { ...ADOPTER, [`/project/${ROOT}/packs.json`]: '{}' };

interface Answer {
  code: Outcome;
  out: string;
  err: string;
  ports: ReturnType<typeof memoryPorts>;
}

const sourcesOf = (manifest: unknown): Assets => memoryPorts({ assets: assetsOf(manifest) }).assets;
const SOURCES = sourcesOf(MANIFEST);
const RELEASED = releasedAssets(SOURCES);

interface Project {
  readonly files: Readonly<Record<string, string>>;
  readonly packs?: readonly string[];
}

async function run(argv: string[], { files, packs }: Project, assets: Assets): Promise<Answer> {
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const ports = { ...memoryPorts({ files }), assets };
  const code = await createAdrCommand(ports, settingsWith(packs)).run(argv, io, placeAt(CWD));
  return { code, out, err, ports };
}

const kindAt = ({ ports }: Answer, path: string) => ports.fs.kindOf(`${CWD}/${path}` as AbsolutePath, false);

function domainsAt({ ports }: Answer): unknown {
  const read = ports.fs.read(`${CWD}/.archgate/config.json` as AbsolutePath);
  return read.kind === 'text' ? JSON.parse(read.text).domains : undefined;
}

describe('success cases', () => {
  describe('an unreleased pack in the repository that holds the pack sources', () => {
    it('is synced with its link and its domain once the config names it', async () => {
      // ARRANGE
      const project = { files: ADOPTER, packs: ['evl'] };
      // ACT
      const actual = await run(['sync'], project, SOURCES);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect([kindAt(actual, HELD_ADR), kindAt(actual, HELD_LINK)]).toEqual(['file', 'symlink']);
      expect(domainsAt(actual)).toEqual({ 'harness-adr': 'HADR', 'harness-eval': 'EVL' });
    });

    it('is left out while the config does not name it', async () => {
      // ARRANGE
      const files = ADOPTER;
      // ACT
      const actual = await run(['sync'], { files }, SOURCES);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect([kindAt(actual, HELD_ADR), kindAt(actual, HELD_LINK)]).toEqual([undefined, undefined]);
      expect(domainsAt(actual)).toEqual({ 'harness-adr': 'HADR' });
    });

    it('is removed again once the config drops it, although history does not list it', async () => {
      // ARRANGE
      const synced = {
        ...ADOPTER,
        [`/project/${HELD_ADR}`]: markdown('EVL-001', "['c/**']"),
      };
      // ACT
      const actual = await run(['sync'], { files: synced, packs: [] }, SOURCES);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect(kindAt(actual, HELD_ADR)).toBeUndefined();
    });

    it('is listed as unreleased', async () => {
      // ARRANGE
      const files = ADOPTER;
      // ACT
      const actual = await run(['packs', 'list'], { files }, SOURCES);
      // ASSERT
      expect(actual.out).toContain('evl (optional, unreleased)');
    });

    it('is in the plan of init and update when chosen, and never offered by it', () => {
      // ARRANGE
      const assets = SOURCES;
      // ACT
      const plan = planPacks(assets, ['evl']);
      // ASSERT
      expect(plan.selected.map((pack) => pack.id)).toEqual(['core', 'evl']);
      expect(plan.optional.map((pack) => pack.id)).toEqual(['hmod']);
    });
  });

  describe('an unreleased pack in any other repository', () => {
    it('is neither delivered nor registered by adr sync', async () => {
      // ARRANGE
      const files = ADOPTER;
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], { files }, RELEASED);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect([kindAt(actual, HELD_ADR), kindAt(actual, HELD_LINK)]).toEqual([undefined, undefined]);
      expect(domainsAt(actual)).toEqual({ 'harness-adr': 'HADR', 'harness-module': 'HMOD' });
    });

    it('is not offered by adr packs list', async () => {
      // ARRANGE
      const files = ADOPTER;
      // ACT
      const actual = await run(['packs', 'list'], { files }, RELEASED);
      // ASSERT
      expect(actual.out).toContain('hmod (optional)');
      expect(actual.out).not.toMatch(/evl/i);
    });

    it('is absent from the plan that init and update read', () => {
      // ARRANGE
      const assets = RELEASED;
      // ACT
      const plan = planPacks(assets, ['hmod']);
      // ASSERT
      expect(plan.optional.map((pack) => pack.id)).toEqual(['hmod']);
      expect(JSON.stringify(plan)).not.toMatch(/evl/i);
    });
  });
});

describe('failure cases', () => {
  describe('an unreleased pack in a repository without the pack sources', () => {
    it.each([
      ['named by --pack', ['sync', '--pack', 'evl'], { files: ADOPTER }],
      ['named by the config', ['sync'], { files: ADOPTER, packs: ['evl'] }],
      ['named beside a file where the pack catalog is', ['sync', '--pack', 'evl'], { files: PLANTED }],
    ])('is refused as unknown when %s, and the answer does not offer it', async (_name, argv, project) => {
      // ARRANGE
      const expected = 'adr: unknown optional ADR pack "evl" (optional packs: hmod)\n';
      // ACT
      const actual = await run(argv, project, RELEASED);
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toBe(expected);
      expect(kindAt(actual, HELD_ADR)).toBeUndefined();
    });
  });

  describe('packs.json', () => {
    it('is refused when its history lists an unreleased ADR, which adr sync would then delete elsewhere', async () => {
      // ARRANGE
      const manifest = { ...MANIFEST, history: [...MANIFEST.history, 'EVL-001-draft'] };
      // ACT
      const actual = await run(['sync'], { files: ADOPTER }, sourcesOf(manifest));
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain('"history" lists the unreleased EVL-001-draft');
    });

    it('is refused when "unreleased" is anything but true', async () => {
      // ARRANGE
      const packs = MANIFEST.packs.map((pack) => (pack.id === 'evl' ? { ...pack, unreleased: 'yes' } : pack));
      // ACT
      const actual = await run(['sync'], { files: ADOPTER }, sourcesOf({ ...MANIFEST, packs }));
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain('pack "evl" sets "unreleased"');
    });
  });
});

describe('edge cases', () => {
  it('leaves an ADR and a domain alone that another repository gave the same name', async () => {
    // ARRANGE
    const config = '{\n  "domains": {\n    "harness-adr": "HADR",\n    "harness-eval": "EVL"\n  }\n}\n';
    const files = { ...ADOPTER, [`/project/${HELD_ADR}`]: 'ours', '/project/.archgate/config.json': config };
    // ACT
    const actual = await run(['sync'], { files }, RELEASED);
    // ASSERT
    expect(actual.ports.fs.read(`${CWD}/${HELD_ADR}` as AbsolutePath)).toEqual({ kind: 'text', text: 'ours' });
    expect(domainsAt(actual)).toEqual({ 'harness-adr': 'HADR', 'harness-eval': 'EVL' });
  });
});
