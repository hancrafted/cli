import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { relPath } from './locator.pure.ts';
import { cwd, startEachTestFromCurrent, useCopyOf, useEmptyRepository } from './testing/case-repository.impure.ts';
import { PACK_ADR_ASSET } from './testing/older-binaries.impure.ts';
import { commitAll, commitIfChanged, read, snapshot, write } from './testing/project-files.impure.ts';
import { manifestOf, recordAs, recordIn } from './testing/recorded-parts.impure.ts';
import { CURRENT, CURRENT_ASSETS } from './testing/shipped-assets.impure.ts';
import { drive, NEXT, runUpdate } from './testing/update-run.impure.ts';

const PACK_ADR_FILE = '.archgate/adrs/HCODE-005-naming.md';

const PACK_CATALOG = 'packages/adr/packs/packs.json';

const SYNCED_SENTENCE = 'A sentence adr sync brought from the edited pack.\n';

const CONFIG_JSON = '.archgate/config.json';

const HANDED_OFF_PREFIXES = [
  'file:.archgate/adrs/',
  'file:.archgate/rules.d.ts',
  'file:.archgate/rule-context.testing.ts',
  `json:${CONFIG_JSON}#/domains/`,
  'link:.claude/rules/',
];

const PACK_PATH_PREFIXES = HANDED_OFF_PREFIXES.filter((prefix) => !prefix.startsWith('json:')).map((prefix) =>
  prefix.slice(prefix.indexOf(':') + 1),
);

const handedOffKeys = (folder: string): string[] =>
  Object.keys(manifestOf(folder).parts).filter((key) => HANDED_OFF_PREFIXES.some((prefix) => key.startsWith(prefix)));

const firstRulesLink = (folder: string): string =>
  Object.keys(snapshot(folder)).find((path) => path.startsWith('.claude/rules/')) ?? '';

function holdPackSources(): void {
  write(cwd, PACK_CATALOG, '{}\n');
  commitAll(cwd, 'track the pack sources');
}

async function handedToAdrSync(): Promise<void> {
  holdPackSources();
  await runUpdate(cwd);
  commitIfChanged(cwd, 'hand the pack paths to adr sync');
}

function syncEditedPack(): void {
  write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}${SYNCED_SENTENCE}`);
  commitAll(cwd, 'adr sync after a pack edit');
}

function renameDomainPrefix(folder: string): void {
  const config = JSON.parse(read(folder, CONFIG_JSON)) as { domains: Record<string, string> };
  config.domains['harness-adr'] = 'HADX';
  write(folder, CONFIG_JSON, `${JSON.stringify(config, null, 2)}\n`);
}

function choosePacks(folder: string, packs: (chosen: string[]) => string[]): void {
  const config = JSON.parse(read(folder, 'harness.config.json')) as { adrPacks: string[] };
  write(folder, 'harness.config.json', `${JSON.stringify({ ...config, adrPacks: packs(config.adrPacks) }, null, 2)}\n`);
  commitAll(folder, 'choose the ADR packs');
}

const EVL_ADR_FILE = '.archgate/adrs/EVL-004-grader-contracts.md';

const EVL_LINK = '.claude/rules/evl-004-grader-contracts.md';

async function deliveredEvlThenDropped(folder: string): Promise<void> {
  choosePacks(folder, (chosen) => [...chosen, 'evl']);
  await runUpdate(folder);
  commitAll(folder, 'deliver the EVL pack');
  choosePacks(folder, (chosen) => chosen.filter((pack) => pack !== 'evl'));
}

const domainsIn = (folder: string): Record<string, string> =>
  (JSON.parse(read(folder, CONFIG_JSON)) as { domains: Record<string, string> }).domains;

const RETIRED_ADR_FILE = '.archgate/adrs/GEN-001-adr.md';

const RETIRED_LINK = '.claude/rules/gen-001-adr.md';

startEachTestFromCurrent('olderPack');

describe('success cases', () => {
  describe('an ADR a pack shipped in an older binary', () => {
    it('is replaced with the ADR this binary ships', async () => {
      // ARRANGE
      useCopyOf('olderPack');
      const shipped = CURRENT.text(PACK_ADR_ASSET);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(`replace file:${PACK_ADR_FILE}`);
      expect(read(cwd, PACK_ADR_FILE)).toBe(shipped);
    });
  });

  describe('a repo that holds the pack sources', () => {
    it('exits 0 from --check after adr sync rewrote a pack ADR, and update leaves the ADR', async () => {
      // ARRANGE
      await handedToAdrSync();
      syncEditedPack();
      const synced = read(cwd, PACK_ADR_FILE);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(checked.code).toBe('succeeded');
      expect(updated.code).toBe('succeeded');
      expect(updated.writes).not.toContain(join(cwd, PACK_ADR_FILE));
      expect(read(cwd, PACK_ADR_FILE)).toBe(synced);
    });

    it('drops the records of the pack files, links and domains and writes nothing to them', async () => {
      // ARRANGE
      holdPackSources();
      const before = snapshot(cwd);
      const manifestPath = '.hancrafted/manifest.json';
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.writes).toEqual([join(cwd, manifestPath)]);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect({ ...snapshot(cwd), [manifestPath]: '' }).toEqual({ ...before, [manifestPath]: '' });
    });

    it('drops the record of a pack ADR, a rules link and a domain that changed, with no conflict', async () => {
      // ARRANGE
      holdPackSources();
      write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}${SYNCED_SENTENCE}`);
      const link = firstRulesLink(cwd);
      rmSync(join(cwd, link));
      symlinkSync('../../.archgate/adrs/HCODE-005-naming.md', join(cwd, link));
      renameDomainPrefix(cwd);
      commitAll(cwd, 'adr sync after a pack edit');
      const before = snapshot(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(snapshot(cwd)[PACK_ADR_FILE]).toBe(before[PACK_ADR_FILE]);
      expect(snapshot(cwd)[link]).toBe(before[link]);
      expect(snapshot(cwd)[CONFIG_JSON]).toBe(before[CONFIG_JSON]);
    });

    it('leaves a rules link adr sync repointed', async () => {
      // ARRANGE
      await handedToAdrSync();
      const link = firstRulesLink(cwd);
      rmSync(join(cwd, link));
      symlinkSync('../../.archgate/adrs/HCODE-005-naming.md', join(cwd, link));
      commitAll(cwd, 'adr sync repointed a link');
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe('succeeded');
      expect(updated.code).toBe('succeeded');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('drops the records of a pack the selection no longer holds, with no delete and no conflict', async () => {
      // ARRANGE
      await deliveredEvlThenDropped(cwd);
      holdPackSources();
      const before = snapshot(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(snapshot(cwd)[EVL_ADR_FILE]).toBe(before[EVL_ADR_FILE]);
      expect(snapshot(cwd)[EVL_LINK]).toBe(before[EVL_LINK]);
      expect(snapshot(cwd)[CONFIG_JSON]).toBe(before[CONFIG_JSON]);
    });

    it('accepts an unreleased pack that adrPacks names, and writes none of its files', async () => {
      // ARRANGE
      choosePacks(cwd, (chosen) => [...chosen, 'hdoc']);
      holdPackSources();
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(Object.keys(snapshot(cwd)).filter((path) => path.toLowerCase().includes('hdoc'))).toEqual([]);
    });

    it('keeps a domain adr sync carries for a project ADR after its pack was dropped', async () => {
      // ARRANGE
      await deliveredEvlThenDropped(cwd);
      for (const path of Object.keys(snapshot(cwd)).filter((name) => /\/(EVL|evl)-00\d-/.test(name)))
        rmSync(join(cwd, path));
      write(cwd, '.archgate/adrs/EVL-099-own-eval-rule.md', '# Own eval rule\n');
      commitAll(cwd, 'adr sync dropped the pack, the project keeps an EVL ADR');
      holdPackSources();
      const carried = { 'harness-eval': 'EVL' };
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.out).not.toContain(`json:${CONFIG_JSON}#/domains/harness-eval`);
      expect(updated.code).toBe('succeeded');
      expect(domainsIn(cwd)).toMatchObject(carried);
      expect(handedOffKeys(cwd)).toEqual([]);
    });

    it('drops the records of a retired pack ADR and its link and leaves both to adr sync', async () => {
      // ARRANGE
      const text = '# A retired pack ADR\n';
      const target = '../../.archgate/adrs/GEN-001-adr.md';
      write(cwd, RETIRED_ADR_FILE, text);
      symlinkSync(target, join(cwd, RETIRED_LINK));
      recordAs(cwd, { kind: 'file', path: relPath(RETIRED_ADR_FILE) }, text);
      recordAs(cwd, { kind: 'link', path: relPath(RETIRED_LINK) }, target);
      commitAll(cwd, 'a pack ADR the packs have since retired');
      holdPackSources();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(recordIn(cwd, `file:${RETIRED_ADR_FILE}`)).toBeUndefined();
      expect(recordIn(cwd, `link:${RETIRED_LINK}`)).toBeUndefined();
      expect(snapshot(cwd)[RETIRED_ADR_FILE]).toBe(before[RETIRED_ADR_FILE]);
      expect(snapshot(cwd)[RETIRED_LINK]).toBe(before[RETIRED_LINK]);
    });

    it('leaves a domain prefix adr sync changed', async () => {
      // ARRANGE
      await handedToAdrSync();
      renameDomainPrefix(cwd);
      commitAll(cwd, 'adr sync changed a domain');
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe('succeeded');
      expect(updated.code).toBe('succeeded');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('drops the pack records and deletes no pack path after archgate left the integrations', async () => {
      // ARRANGE
      holdPackSources();
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => id !== 'archgate');
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd, 'drop archgate from the integrations');
      const packPaths = Object.entries(snapshot(cwd)).filter(([path]) =>
        PACK_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)),
      );
      const domains = domainsIn(cwd);
      const noConflict = /0 conflict\(s\)/;
      // ACT
      const updated = await runUpdate(cwd);
      commitIfChanged(cwd, 'update without archgate');
      const checked = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(updated.code).toBe('succeeded');
      expect(updated.out).toMatch(noConflict);
      expect(handedOffKeys(cwd)).toEqual([]);
      expect(packPaths).not.toEqual([]);
      for (const [path, text] of packPaths) expect(snapshot(cwd)[path]).toBe(text);
      expect(domainsIn(cwd)).toEqual(domains);
      expect(checked.code).toBe('succeeded');
    });
  });
});

describe('failure cases', () => {
  describe('an ADR a pack shipped that the user edited', () => {
    it('refuses it as edited and leaves every file untouched', async () => {
      // ARRANGE
      write(cwd, PACK_ADR_FILE, `${read(cwd, PACK_ADR_FILE)}A project rule.\n`);
      commitAll(cwd);
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict edited file:${PACK_ADR_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a domain prefix the user changed in a repo without the pack sources', () => {
    it('is a conflict and is left alone', async () => {
      // ARRANGE
      renameDomainPrefix(cwd);
      commitAll(cwd);
      const conflict = `conflict edited json:${CONFIG_JSON}#/domains/harness-adr`;
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(conflict);
      expect(snapshot(cwd)).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('an unreleased pack that adrPacks names, under a binary that does not carry it', () => {
    it.each([
      ['a repo without the pack sources', () => undefined],
      ['a repo that tracks a file where the pack catalog is', holdPackSources],
    ])('is refused in %s, and nothing is written', async (_name, arrange) => {
      // ARRANGE
      choosePacks(cwd, (chosen) => [...chosen, 'hdoc']);
      arrange();
      const list = (prefix: string) => CURRENT_ASSETS.list(prefix).filter((id) => !id.includes('/HDOC-'));
      // ACT
      const outcome = await runUpdate(cwd, [], { assets: { ...CURRENT_ASSETS, list } });
      // ASSERT
      expect(outcome.code).not.toBe('succeeded');
      expect(outcome.err).toContain('unknown optional ADR pack "hdoc"');
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('a pack catalog that is not committed', () => {
    it('does not make the repo hold the pack sources, so an edited pack ADR is still a conflict', async () => {
      // ARRANGE
      syncEditedPack();
      write(cwd, PACK_CATALOG, '{}\n');
      const conflict = `conflict edited file:${PACK_ADR_FILE}`;
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(conflict);
    });
  });

  describe('init in a repo that holds the pack sources', () => {
    it('leaves the pack ADRs and rules links to adr sync', async () => {
      // ARRANGE
      useEmptyRepository();
      holdPackSources();
      // ACT
      const outcome = await drive({ command: 'init', cwd, argv: ['--yes'] }, {});
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(snapshot(cwd)[PACK_ADR_FILE]).toBeUndefined();
      expect(firstRulesLink(cwd)).toBe('');
    });
  });
});
