import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createAdrCommand } from '../index.ts';

const ROOT = 'packages/adr/packs';
const CORE_ADR = '.archgate/adrs/HADR-001-content.md';
const MODULE_ADR = '.archgate/adrs/HMOD-001-layout.md';

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    { id: 'core', label: 'Core ADRs', optional: false, adrs: ['HADR-001'] },
    { id: 'hmod', label: 'Module ADRs', optional: true, adrs: ['HMOD-001'] },
  ],
  history: ['HADR-001-content', 'HMOD-001-layout'],
  supportingFiles: [],
  seededFiles: ['rules.d.ts'],
};

const PACKS: Readonly<Record<string, string>> = {
  [`${ROOT}/packs.json`]: JSON.stringify(MANIFEST),
  [`${ROOT}/rules.d.ts`]: 'declare const rules: 1;\n',
  [`${ROOT}/adrs/HADR-001-content.md`]: "---\nid: HADR-001\ntitle: 'Content'\npaths: ['a/**']\n---\n",
  [`${ROOT}/adrs/HMOD-001-layout.md`]: "---\nid: HMOD-001\ntitle: 'Layout'\npaths: ['b/**']\n---\n",
};

interface Outcome {
  readonly code: ExitCode;
  readonly err: string;
  readonly textAt: (path: string) => string | undefined;
}

async function run(argv: readonly string[], seed: MemorySeed): Promise<Outcome> {
  const files = { '/project/.git': 'gitdir: elsewhere', ...seed.files };
  const ports = memoryPorts({ ...seed, assets: PACKS, files });
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand(ports).run(argv, io, '/project' as AbsolutePath);
  const textAt = (path: string): string | undefined => {
    const read = ports.fs.read(`/project/${path}` as AbsolutePath);
    return read.kind === 'text' ? read.text : undefined;
  };
  return { code, err, textAt };
}

describe('success cases', () => {
  describe('adr sync --pack without a recorded choice', () => {
    it('records the installed pack that --pack names', async () => {
      // ARRANGE
      const seed = { files: { [`/project/${MODULE_ADR}`]: 'installed' } };
      // ACT
      const actual = await run(['sync', '--pack', 'hmod'], seed);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.textAt('harness.config.json')).toBe('{\n  "adrPacks": ["hmod"]\n}\n');
    });
  });
});

describe('failure cases', () => {
  describe('adr sync with an input that it cannot read', () => {
    it.each<[string, MemorySeed]>([
      ['harness.config.json', { directories: ['/project/harness.config.json'] }],
      ['.archgate/config.json', { directories: ['/project/.archgate/config.json'] }],
      ['.archgate/config.json', { symlinks: { '/project/.archgate/config.json': 'gone.json' } }],
      [CORE_ADR, { directories: [`/project/${CORE_ADR}`] }],
      ['.archgate/adrs', { files: { '/project/.archgate/adrs': 'a file' } }],
      ['.claude/rules', { files: { '/project/.claude/rules': 'a file' } }],
      ['.claude', { files: { '/project/.claude': 'a file' } }],
      ['.claude', { symlinks: { '/project/.claude': 'gone' } }],
    ])('exits 2, names %s and writes nothing for %j', async (path, seed) => {
      // ARRANGE
      const argvs = [['sync'], ['sync', '--check'], ['sync', '--pack', 'hmod']];
      const message = `adr: ${path} cannot be read (`;
      // ACT
      const actual = await Promise.all(argvs.map((argv) => run(argv, seed)));
      // ASSERT
      for (const { code, err, textAt } of actual) {
        expect(code).toBe(2);
        expect(err).toContain(message);
        expect(textAt('.archgate/rules.d.ts')).toBeUndefined();
      }
    });
  });

  describe('adr sync with an installed pack that no config chooses', () => {
    it.each([['{ "adrPack": ["hmod"] }'], ['{}']])('exits 2 and keeps the pack for the config %s', async (config) => {
      // ARRANGE
      const files = { '/project/harness.config.json': config, [`/project/${MODULE_ADR}`]: 'installed' };
      // ACT
      const actual = await run(['sync'], { files });
      // ASSERT
      expect(actual.code).toBe(2);
      expect(actual.err).toContain('Add "adrPacks": ["hmod"] to keep them');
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
      expect(actual.code).toBe(0);
      expect(actual.textAt(own)).toBe('ours');
    });
  });
});
