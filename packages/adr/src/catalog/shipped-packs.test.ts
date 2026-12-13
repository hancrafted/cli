import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ExitCode, Io } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';
import { createAdrCommand } from '../index.ts';
import { PACK_IDS } from '../contract.ts';
import { readCatalog } from './catalog.impure.ts';
import { stemOf } from './adr-files.pure.ts';

const assets = treeAssets(sourceTreeRoot());
const SHIPPED_ADRS = 22;
const CORE_ADRS = 16;
const REPO_ONLY_ADR = 'HCODE-006';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

async function syncInto(argv: string[], target: AbsolutePath): Promise<{ code: ExitCode; err: string }> {
  let err = '';
  const io: Io = { out: () => undefined, err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createAdrCommand(nodePorts(assets)).run(argv, io, target);
  return { code, err };
}

function scratchTarget(): AbsolutePath {
  const target = mkdtempSync(join(tmpdir(), 'adr-shipped-'));
  cleanups.push(() => rmSync(target, { recursive: true, force: true }));
  return target as AbsolutePath;
}

describe('success cases', () => {
  describe('the shipped catalog', () => {
    it('holds 22 ADRs, 16 in the required core pack and 6 in the optional hmod pack', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      // ACT
      const actual = catalog.manifest.packs.map((pack) => [pack.id, pack.optional, pack.adrs.length]);
      // ASSERT
      expect(catalog.adrs).toHaveLength(SHIPPED_ADRS);
      expect(actual).toEqual([
        ['core', false, CORE_ADRS],
        ['hmod', true, SHIPPED_ADRS - CORE_ADRS],
      ]);
    });

    it('has the pack ids the contract names', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      // ACT
      const actual = catalog.manifest.packs.map((pack) => pack.id);
      // ASSERT
      expect(actual).toEqual([...PACK_IDS]);
    });

    it('ships no ADR that it also retires', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      const shipped = catalog.adrs.map((adr) => stemOf(adr.doc));
      // ACT
      const actual = catalog.manifest.retired.filter((stem) => shipped.includes(stem));
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('ships no HCODE-006 in any pack and lists it as the one project-owned ADR', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      // ACT
      const shipped = catalog.adrs.filter((adr) => adr.doc.startsWith(`${REPO_ONLY_ADR}-`));
      // ASSERT
      expect(shipped).toEqual([]);
      expect(catalog.manifest.projectOwned).toEqual([REPO_ONLY_ADR]);
    });
  });

  describe('adr sync on a real folder', () => {
    it('writes every ADR with its relative symlink, and the folder then matches the packs', async () => {
      // ARRANGE
      const target = scratchTarget();
      const catalog = readCatalog(assets);
      // ACT
      const synced = await syncInto(['sync', '--pack', 'hmod'], target);
      const checked = await syncInto(['sync', '--check', '--pack', 'hmod'], target);
      // ASSERT
      expect([synced.code, checked.code]).toEqual([0, 0]);
      for (const adr of catalog.adrs) {
        const link = join(target, '.claude', 'rules', adr.doc.toLowerCase());
        expect(readFileSync(join(target, '.archgate', 'adrs', adr.doc), 'utf8')).toBe(
          catalog.texts.get(`adrs/${adr.doc}`),
        );
        expect(adr.scoped ? readlinkSync(link) : lstatSync(link, { throwIfNoEntry: false })).toEqual(
          adr.scoped ? `../../.archgate/adrs/${adr.doc}` : undefined,
        );
      }
    });

    it('writes no HCODE-006 file and no link for it into a fresh folder, whatever the packs', async () => {
      // ARRANGE
      const target = scratchTarget();
      // ACT
      await syncInto(['sync', '--pack', 'hmod'], target);
      const written = [
        ...readdirSync(join(target, '.archgate', 'adrs')),
        ...readdirSync(join(target, '.claude', 'rules')),
      ];
      // ASSERT
      expect(written.filter((name) => name.toLowerCase().startsWith(REPO_ONLY_ADR.toLowerCase()))).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr sync --check on a real folder', () => {
    it('exits 1 once one line of a synced ADR is edited by hand', async () => {
      // ARRANGE
      const target = scratchTarget();
      await syncInto(['sync'], target);
      const comments = join(target, '.archgate', 'adrs', 'HCODE-003-comments.md');
      writeFileSync(comments, readFileSync(comments, 'utf8').replace('## Context', '## Context (edited)'));
      // ACT
      const actual = await syncInto(['sync', '--check'], target);
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.err).toContain('.archgate/adrs/HCODE-003-comments.md differs from the pack');
    });
  });
});

describe('edge cases', () => {
  describe('adr sync on a real folder', () => {
    it('leaves the optional pack out unless it is chosen', async () => {
      // ARRANGE
      const target = scratchTarget();
      // ACT
      await syncInto(['sync'], target);
      // ASSERT
      expect(
        lstatSync(join(target, '.archgate', 'adrs', 'HMOD-001-source-layout.md'), { throwIfNoEntry: false }),
      ).toBeUndefined();
      expect(lstatSync(join(target, '.archgate', 'adrs', 'HADR-001-adr-content.md')).isFile()).toBe(true);
    });

    it('keeps a project-owned HCODE-006 with its rules, its test and its link, and --check still passes', async () => {
      // ARRANGE
      const target = scratchTarget();
      const adrs = join(target, '.archgate', 'adrs');
      const stem = `${REPO_ONLY_ADR}-escalated-tech-debt`;
      const owned = [`${stem}.md`, `${stem}.rules.ts`, `${stem}.rules.test.ts`];
      mkdirSync(adrs, { recursive: true });
      mkdirSync(join(target, '.claude', 'rules'), { recursive: true });
      for (const file of owned) writeFileSync(join(adrs, file), 'own\n');
      symlinkSync(`../../.archgate/adrs/${stem}.md`, join(target, '.claude', 'rules', `${stem.toLowerCase()}.md`));
      // ACT
      const synced = await syncInto(['sync'], target);
      const checked = await syncInto(['sync', '--check'], target);
      // ASSERT
      expect([synced.code, checked.code]).toEqual([0, 0]);
      expect(readdirSync(adrs).filter((name) => name.startsWith(`${REPO_ONLY_ADR}-`))).toEqual(owned.toSorted());
      expect(readlinkSync(join(target, '.claude', 'rules', `${stem.toLowerCase()}.md`))).toBe(
        `../../.archgate/adrs/${stem}.md`,
      );
    });
  });
});
