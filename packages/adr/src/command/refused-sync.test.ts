import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Fs, Io, Outcome } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createAdrCommand } from '../index.ts';
import { settingsWith } from './settings.testing.ts';

const ROOT = 'packages/adr/packs';
const CORE_ADR = '.archgate/adrs/HADR-001-content.md';
const MODULE_ADR = '.archgate/adrs/HMOD-001-layout.md';
const EVAL_ADR = '.archgate/adrs/HEVAL-001-suite.md';
const CORE_LINK = '.claude/rules/hadr-001-content.md';

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD', 'harness-eval': 'HEVAL' },
  packs: [
    { id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001'] },
    { id: 'hmod', label: 'Module ADRs', optional: true, adrs: ['HMOD-001'] },
    { id: 'evl', label: 'Eval ADRs', optional: true, adrs: ['HEVAL-001'] },
  ],
  history: ['HADR-001-content', 'HMOD-001-layout', 'HEVAL-001-suite'],
  supportingFiles: [],
  seededFiles: ['rules.d.ts'],
};

const PACKS: Readonly<Record<string, string>> = {
  [`${ROOT}/packs.json`]: JSON.stringify(MANIFEST),
  [`${ROOT}/rules.d.ts`]: 'declare const rules: 1;\n',
  [`${ROOT}/adrs/HADR-001-content.md`]: "---\nid: HADR-001\ntitle: 'Content'\npaths: ['a/**']\n---\n",
  [`${ROOT}/adrs/HMOD-001-layout.md`]: "---\nid: HMOD-001\ntitle: 'Layout'\npaths: ['b/**']\n---\n",
  [`${ROOT}/adrs/HEVAL-001-suite.md`]: "---\nid: HEVAL-001\ntitle: 'Suite'\npaths: ['c/**']\n---\n",
};

interface Answer {
  readonly code: Outcome;
  readonly out: string;
  readonly err: string;
  readonly textAt: (path: string) => string | undefined;
}

type Disk = (fs: Fs) => Fs;

const healthy: Disk = (fs) => fs;

function notSearchable(folder: string): Disk {
  const isBelow = (path: string): boolean => path.startsWith(`/project/${folder}/`);
  return (fs) => ({
    ...fs,
    kindOf: (path, follow) => (isBelow(path) ? undefined : fs.kindOf(path, follow)),
    realPath: (path) => (isBelow(path) ? undefined : fs.realPath(path)),
    read: (path) => (isBelow(path) ? { kind: 'failed', code: 'EACCES' } : fs.read(path)),
  });
}

function refusesLink(path: string): Disk {
  return (fs) => ({
    ...fs,
    link: (target, link) => {
      if (link === `/project/${path}`) throw new Error(`EACCES: ${path}`);
      fs.link(target, link);
    },
  });
}

interface Seed extends MemorySeed {
  readonly packs?: readonly string[];
}

async function run(argv: readonly string[], { packs, ...seed }: Seed, disk: Disk = healthy): Promise<Answer> {
  const files = { '/project/.git': 'gitdir: elsewhere', ...seed.files };
  const ports = memoryPorts({ ...seed, assets: PACKS, files });
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand({ ...ports, fs: disk(ports.fs) }, settingsWith(packs)).run(
    argv,
    io,
    placeAt('/project' as AbsolutePath),
  );
  const textAt = (path: string): string | undefined => {
    const read = ports.fs.read(`/project/${path}` as AbsolutePath);
    return read.kind === 'text' ? read.text : undefined;
  };
  return { code, out, err, textAt };
}

const CHOSE_NOTHING = { packs: [] };

describe('success cases', () => {
  describe('adr sync --pack without a recorded choice', () => {
    it('records the installed pack that --pack names', async () => {
      // ARRANGE
      const seed = { files: { [`/project/${MODULE_ADR}`]: 'installed' } };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], seed);
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect(actual.textAt('hancrafted.config.yaml')).toBe('adr.packs: hmod\n');
    });
  });
});

describe('failure cases', () => {
  describe('adr sync with an input that it cannot read', () => {
    it.each<[string, Seed]>([
      ['.archgate/config.json', { directories: ['/project/.archgate/config.json'] }],
      ['.archgate/config.json', { symlinks: { '/project/.archgate/config.json': 'gone.json' } }],
      [CORE_ADR, { directories: [`/project/${CORE_ADR}`] }],
      ['.archgate/adrs', { files: { '/project/.archgate/adrs': 'a file' } }],
      ['.claude/rules', { files: { '/project/.claude/rules': 'a file' } }],
      ['.claude', { files: { '/project/.claude': 'a file' } }],
      ['.claude', { symlinks: { '/project/.claude': 'gone' } }],
      ['.archgate', { files: { '/project/.archgate': 'a file' } }],
      ['.archgate', { symlinks: { '/project/.archgate': 'gone' } }],
      [MODULE_ADR, { ...CHOSE_NOTHING, directories: [`/project/${MODULE_ADR}`] }],
      [MODULE_ADR, { ...CHOSE_NOTHING, symlinks: { [`/project/${MODULE_ADR}`]: 'gone.md' } }],
    ])('exits 2, names %s and writes nothing for %j', async (path, seed) => {
      // ARRANGE
      const argvs = [['sync'], ['sync', '--check'], ['sync', '--pack', 'hmod']];
      const line = new RegExp(`^adr: ${path} cannot be read \\(.+\\n$`);
      // ACT
      const actual = await Promise.all(argvs.map((argv) => run(argv, seed)));
      // ASSERT
      for (const { code, err, textAt } of actual) {
        expect(code).toBe('invalidCall');
        expect(err).toMatch(line);
        expect(textAt('.archgate/rules.d.ts')).toBeUndefined();
      }
    });
  });

  describe('adr sync with a folder whose entries it can list but not open', () => {
    it.each([
      ['.archgate', { files: { [`/project/${CORE_ADR}`]: 'edited' } }],
      ['.claude/rules', { symlinks: { [`/project/${CORE_LINK}`]: `../../${CORE_ADR}` } }],
    ])('exits 2, names only %s and writes nothing', async (folder, seed) => {
      // ARRANGE
      const line = new RegExp(`^adr: ${folder} cannot be read \\(.+\\n$`);
      // ACT
      const actual = await run(['sync'], seed, notSearchable(folder));
      // ASSERT
      expect([actual.code, actual.out]).toEqual(['invalidCall', '']);
      expect(actual.err).toMatch(line);
      expect(actual.textAt('.archgate/rules.d.ts')).toBeUndefined();
    });
  });

  describe('adr sync that fails after it changed something', () => {
    it('exits 3 and still names each change that it made', async () => {
      // ARRANGE
      const seed = { files: { [`/project/${CORE_ADR}`]: 'edited by hand' } };
      // ACT
      const actual = await run(['sync'], seed, refusesLink(CORE_LINK));
      // ASSERT
      expect(actual.code).toBe('environmentFailed');
      expect(actual.err).toContain(`EACCES: ${CORE_LINK}`);
      expect(actual.out).toBe(
        [
          `replaced ${CORE_ADR} (its text differed from the shipped one)`,
          'wrote .archgate/rules.d.ts',
          'updated the pack domains in .archgate/config.json',
          '',
        ].join('\n'),
      );
    });
  });

  describe('adr sync with a config that changed after the command read it', () => {
    it('exits 3 and writes neither the config nor an ADR', async () => {
      // ARRANGE
      const config = 'slots: { enabled: true }\n';
      const files = { '/project/hancrafted.config.yaml': config };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], { files });
      // ASSERT
      expect([actual.code, actual.out]).toEqual(['environmentFailed', '']);
      expect(actual.err).toContain('hancrafted.config.yaml changed after this command read it. Nothing was changed');
      expect([actual.textAt('hancrafted.config.yaml'), actual.textAt(CORE_ADR)]).toEqual([config, undefined]);
    });
  });

  describe('adr sync with an installed pack that no config chooses', () => {
    it('names the pack of --pack too, so that the advice keeps it', async () => {
      // ARRANGE
      const files = { [`/project/${MODULE_ADR}`]: 'installed', [`/project/${EVAL_ADR}`]: 'installed' };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], { files });
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('this project holds ADRs of evl.');
      expect(actual.err).toContain(
        'Add "adr: { packs: [hmod, evl] }" to keep them, or "adr: { packs: [hmod] }" to remove them.',
      );
    });

    it('exits 2 and keeps the pack', async () => {
      // ARRANGE
      const files = { [`/project/${MODULE_ADR}`]: 'installed' };
      // ACT
      const actual = await run(['sync'], { files });
      // ASSERT
      expect(actual.code).toBe('invalidCall');
      expect(actual.err).toContain('Add "adr: { packs: [hmod] }" to keep them');
      expect(actual.textAt(MODULE_ADR)).toBe('installed');
    });
  });
});

describe('edge cases', () => {
  describe('adr sync without a config', () => {
    it('does not take an ADR of the project for an installed pack', async () => {
      // ARRANGE
      const own = '.archgate/adrs/HMOD-009-ours.md';
      // ACT
      const actual = await run(['sync'], { files: { [`/project/${own}`]: 'ours' } });
      // ASSERT
      expect(actual.code).toBe('succeeded');
      expect(actual.textAt(own)).toBe('ours');
    });
  });
});
