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
import type { AbsolutePath, Assets, ExitCode, Io } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';

import { PACK_IDS } from '../contract.ts';
import { createAdrCommand } from '../index.ts';
import { stemOf } from './adr-files.pure.ts';
import { readCatalog, releasedAssets } from './catalog.impure.ts';

const sources = treeAssets(sourceTreeRoot());
const assets = releasedAssets(sources);
const SHIPPED_ADRS = 27;
const CORE_ADRS = 17;
const UNRELEASED_PACK = 'hdoc';
const REPO_ONLY_ADR = 'HCODE-006';
const SHARED_STAND_IN_IMPORT = "from '../rule-context.testing'";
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
  mkdirSync(join(target, '.git'));
  return target as AbsolutePath;
}

describe('success cases', () => {
  describe('the shipped catalog', () => {
    it('ships core by default and offers module and eval rules independently', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      // ACT
      const actual = catalog.manifest.packs.map((pack) => [pack.id, pack.optional, pack.adrs.length]);
      // ASSERT
      expect(catalog.adrs).toHaveLength(SHIPPED_ADRS);
      expect(actual).toEqual([
        ['core', false, CORE_ADRS],
        ['hmod', true, 6],
        ['evl', true, 4],
      ]);
    });

    it('has the pack ids the contract names', () => {
      // ARRANGE
      const catalog = readCatalog(sources);
      // ACT
      const actual = catalog.manifest.packs.map((pack) => pack.id);
      // ASSERT
      expect(actual).toEqual([...PACK_IDS]);
    });

    it('holds the document conventions back: only the repository that has the pack sources sees them', () => {
      // ARRANGE
      const packsOf = (from: Assets) => readCatalog(from).manifest.packs.map((pack) => pack.id);
      // ACT
      const [adopters, here] = [packsOf(assets), packsOf(sources)];
      // ASSERT
      expect(here.filter((id) => !adopters.includes(id))).toEqual([UNRELEASED_PACK]);
      const offered = readCatalog(assets);
      const names = [
        ...Object.values(offered.manifest.domains),
        ...offered.adrs.map((adr) => adr.id),
        ...offered.manifest.history,
      ];
      expect(names.filter((name) => name.startsWith('HDOC'))).toEqual([]);
    });

    it('has every rules test build its RuleContext with the shared stand-in', () => {
      // ARRANGE
      const catalog = readCatalog(sources);
      const tests = catalog.adrs.flatMap((adr) => adr.files).filter((file) => file.path.endsWith('.rules.test.ts'));
      // ACT
      const handBuilt = tests.filter((file) => !file.text.includes(SHARED_STAND_IN_IMPORT)).map((file) => file.path);
      // ASSERT
      expect(tests.length).toBeGreaterThan(0);
      expect(handBuilt).toEqual([]);
    });

    it('neither ships HCODE-006 nor lists it in the history, so sync never writes or retires it', () => {
      // ARRANGE
      const catalog = readCatalog(assets);
      // ACT
      const stems = [...catalog.adrs.map((adr) => stemOf(adr.doc)), ...catalog.manifest.history];
      // ASSERT
      expect(stems.filter((stem) => stem.startsWith(`${REPO_ONLY_ADR}-`))).toEqual([]);
    });
  });

  describe('adr sync on a real folder', () => {
    it('writes every ADR with its relative symlink, and the folder then matches the packs', async () => {
      // ARRANGE
      const target = scratchTarget();
      const catalog = readCatalog(assets);
      // ACT
      const packs = ['--pack', 'hmod', '--pack', 'evl'];
      const synced = await syncInto(['sync', ...packs], target);
      const checked = await syncInto(['sync', '--check', ...packs], target);
      // ASSERT
      expect([synced.code, checked.code]).toEqual([0, 0]);
      for (const adr of catalog.adrs) {
        const link = join(target, '.claude', 'rules', adr.doc.toLowerCase());
        for (const file of adr.files) {
          expect(readFileSync(join(target, '.archgate', file.path), 'utf8')).toBe(file.text);
        }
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

  describe('adr sync on a folder with a file or folder where a link goes', () => {
    it('removes neither, exits 1 and names both paths, under sync and under --check', async () => {
      // ARRANGE
      const target = scratchTarget();
      await syncInto(['sync'], target);
      const rules = join(target, '.claude', 'rules');
      const note = join(rules, 'hadr-001-adr-content.md');
      const folder = join(rules, 'hadr-002-adr-layout-and-frontmatter.md');
      rmSync(note);
      rmSync(folder);
      writeFileSync(note, 'my notes\n');
      mkdirSync(folder);
      writeFileSync(join(folder, 'keep'), 'mine\n');
      // ACT
      const synced = await syncInto(['sync'], target);
      const checked = await syncInto(['sync', '--check'], target);
      // ASSERT
      expect([synced.code, checked.code]).toEqual([1, 1]);
      for (const err of [synced.err, checked.err]) {
        expect(err).toContain('.claude/rules/hadr-001-adr-content.md');
        expect(err).toContain('.claude/rules/hadr-002-adr-layout-and-frontmatter.md');
      }
      expect(readFileSync(note, 'utf8')).toBe('my notes\n');
      expect(readFileSync(join(folder, 'keep'), 'utf8')).toBe('mine\n');
    });
  });
});

describe('edge cases', () => {
  describe('adr sync on a real folder', () => {
    it('seeds rules.d.ts when it is missing and leaves the copy archgate regenerated alone', async () => {
      // ARRANGE
      const target = scratchTarget();
      const types = join(target, '.archgate', 'rules.d.ts');
      await syncInto(['sync'], target);
      const seeded = readFileSync(types, 'utf8');
      writeFileSync(types, `${seeded}declare type Newer = 1;\n`);
      // ACT
      const checked = await syncInto(['sync', '--check'], target);
      await syncInto(['sync'], target);
      const kept = readFileSync(types, 'utf8');
      rmSync(types);
      const missing = await syncInto(['sync', '--check'], target);
      await syncInto(['sync'], target);
      // ASSERT
      expect([checked.code, missing.code]).toEqual([0, 1]);
      expect(kept).toBe(`${seeded}declare type Newer = 1;\n`);
      expect(readFileSync(types, 'utf8')).toBe(seeded);
    });

    it('removes an optional pack, with its domain, once adrPacks no longer lists it, and --check then passes', async () => {
      // ARRANGE
      const target = scratchTarget();
      await syncInto(['sync', '--pack', 'hmod'], target);
      writeFileSync(join(target, 'harness.config.json'), '{ "adrPacks": [] }\n');
      const adr = join(target, '.archgate', 'adrs', 'HMOD-001-source-layout.md');
      const link = join(target, '.claude', 'rules', 'hmod-001-source-layout.md');
      // ACT
      const dropped = await syncInto(['sync'], target);
      const checked = await syncInto(['sync', '--check'], target);
      // ASSERT
      expect([dropped.code, checked.code]).toEqual([0, 0]);
      expect([adr, link].map((path) => lstatSync(path, { throwIfNoEntry: false }))).toEqual([undefined, undefined]);
      expect(lstatSync(join(target, '.archgate', 'adrs', 'HADR-001-adr-content.md')).isFile()).toBe(true);
      expect(readFileSync(join(target, '.archgate', 'config.json'), 'utf8')).not.toContain('harness-module');
    });

    it('deletes the rule and the test of each ADR that the plugin for oxlint checks now', async () => {
      // ARRANGE
      const target = scratchTarget();
      await syncInto(['sync'], target);
      const adrs = join(target, '.archgate', 'adrs');
      const former = ['HCODE-005-naming.rules.ts', 'HCODE-005-naming.rules.test.ts'];
      for (const file of former) writeFileSync(join(adrs, file), 'former\n');
      // ACT
      const checked = await syncInto(['sync', '--check'], target);
      const synced = await syncInto(['sync'], target);
      // ASSERT
      expect([checked.code, synced.code]).toEqual([1, 0]);
      expect(readdirSync(adrs).filter((name) => name.startsWith('HCODE-005-'))).toEqual(['HCODE-005-naming.md']);
    });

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

    it('keeps a target ADR in a pack domain that the packs never shipped, with its rules, its test and its link', async () => {
      // ARRANGE
      const target = scratchTarget();
      await syncInto(['sync'], target);
      const adrs = join(target, '.archgate', 'adrs');
      const own = ['HCODE-007-ours.md', 'HCODE-007-ours.rules.ts', 'HCODE-007-ours.rules.test.ts'];
      for (const file of own) writeFileSync(join(adrs, file), 'own\n');
      symlinkSync('../../.archgate/adrs/HCODE-007-ours.md', join(target, '.claude', 'rules', 'hcode-007-ours.md'));
      // ACT
      const synced = await syncInto(['sync'], target);
      const checked = await syncInto(['sync', '--check'], target);
      // ASSERT
      expect([synced.code, checked.code]).toEqual([0, 0]);
      expect(readdirSync(adrs).filter((name) => name.startsWith('HCODE-007-'))).toEqual(own.toSorted());
      expect(readlinkSync(join(target, '.claude', 'rules', 'hcode-007-ours.md'))).toBe(
        '../../.archgate/adrs/HCODE-007-ours.md',
      );
    });

    it('keeps the repo-only HCODE-006 with its rules, its test and its link, and --check still passes', async () => {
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
