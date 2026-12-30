import { describe, expect, it } from 'vitest';
import { CONFIG_FILE, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  adr,
  adrDocument,
  adrFiles,
  ARCHGATE_CONFIG,
  CHOICE_KEY,
  choiceOf,
  configOf,
  domainsOf,
  linkTo,
  project,
  read,
  ruleLinks,
  syncedProject,
  treeOf,
} from './support/project.ts';

describe('success cases', () => {
  it('lists each pack with its status and its ADRs, also outside a project', () => {
    // ARRANGE
    const folder = temporaryFolder();

    // ACT
    const outcome = adr(folder, ['packs', 'list']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toMatch(/core\b.*required[^]*HADR-001\s+\w+/);
    expect(outcome.stdout).toMatch(/hmod\b.*optional[^]*HMOD-001\s+\w+/);
    expect(outcome.stdout).toMatch(/evl\b.*optional[^]*EVL-001\s+\w+/);
    expect(treeOf(folder)).toEqual({});
  });

  it('installs no optional pack that nobody chose', () => {
    // ARRANGE
    const folder = project();

    // ACT
    adr(folder, ['sync']);

    // ASSERT
    expect([...adrFiles(folder, 'HMOD'), ...adrFiles(folder, 'EVL')]).toEqual([]);
    expect(domainsOf(folder)).not.toHaveProperty('harness-module');
  });

  it('installs a pack that --pack names, with its domain and its links', () => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, ['sync', '--pack', 'hmod']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(linkTo(folder, adrDocument(folder, 'HMOD-001'))).toBeDefined();
    expect(domainsOf(folder)).toMatchObject({ 'harness-adr': 'HADR', 'harness-module': 'HMOD' });
    expect(adrFiles(folder, 'EVL')).toEqual([]);
  });

  it('installs and keeps each pack when --pack is given twice', () => {
    // ARRANGE
    const folder = project();
    adr(folder, ['sync', '--pack', 'hmod', '--pack', 'evl']);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect([adrFiles(folder, 'HMOD').length, adrFiles(folder, 'EVL').length]).not.toContain(0);
  });

  it('keeps a pack that --pack named once in every later sync', () => {
    // ARRANGE
    const folder = project();
    adr(folder, ['sync', '--pack', 'hmod']);
    const before = treeOf(folder);

    // ACT
    const outcomes = [adr(folder, ['sync', '--check']), adr(folder, ['sync'])];

    // ASSERT
    expect(outcomes.map(({ status }) => status)).toEqual([0, 0]);
    expect(adrFiles(folder, 'HMOD')).not.toEqual([]);
    expect(treeOf(folder)).toEqual(before);
  });

  it('removes the ADRs, links and domain of a pack that the config no longer lists', () => {
    // ARRANGE
    const folder = syncedProject(choiceOf('hmod', 'evl'));
    const document = adrDocument(folder, 'HMOD-001');
    writeFiles(folder, choiceOf('evl'));

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain(document);
    expect([...adrFiles(folder, 'HMOD'), ...ruleLinks(folder, 'HMOD')]).toEqual([]);
    expect(domainsOf(folder)).not.toHaveProperty('harness-module');
    expect(domainsOf(folder)).toMatchObject({ 'harness-adr': 'HADR', 'harness-eval': 'EVL' });
    expect([...adrFiles(folder, 'EVL'), ...ruleLinks(folder, 'EVL')]).not.toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['an unknown pack', 'no-such-pack'],
    ['the required pack', 'core'],
  ])('refuses %s after --pack, names it and writes nothing', (_kind, pack) => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, ['sync', '--pack', 'hmod', '--pack', pack]);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stderr).toContain(pack);
    expect(treeOf(folder)).toEqual({});
  });

  it('refuses an unknown pack in the config and names the packs to choose from', () => {
    // ARRANGE
    const folder = project(choiceOf('no-such-pack'));
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stderr).toMatch(/no-such-pack[^]*hmod[^]*evl/);
    expect(treeOf(folder)).toEqual(before);
  });
});

describe('edge cases', () => {
  it('records a named pack in a config that has other settings only', () => {
    // ARRANGE
    const folder = project(configOf({ baseBranch: 'trunk' }));
    adr(folder, ['sync', '--pack', 'hmod']);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(adrFiles(folder, 'HMOD')).not.toEqual([]);
    expect(read(folder, CONFIG_FILE)).toMatch(/baseBranch\W+trunk/);
  });

  it('adds a named pack to the recorded ones and keeps the other settings of the project', () => {
    // ARRANGE
    const folder = project(configOf({ baseBranch: 'trunk', [CHOICE_KEY]: ['evl'] }));
    adr(folder, ['sync', '--pack', 'hmod']);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect([adrFiles(folder, 'EVL').length, adrFiles(folder, 'HMOD').length]).not.toContain(0);
    expect(read(folder, CONFIG_FILE)).toMatch(/baseBranch\W+trunk/);
  });

  it('leaves the config alone when it already lists the named pack', () => {
    // ARRANGE
    const choice = `{ "${CHOICE_KEY}": [ "hmod" ] }`;
    const folder = project({ [CONFIG_FILE]: choice });

    // ACT
    adr(folder, ['sync', '--pack', 'hmod']);

    // ASSERT
    expect(read(folder, CONFIG_FILE)).toBe(choice);
  });

  it('keeps an ADR of the project in the domain of a dropped pack, and the domain with it', () => {
    // ARRANGE
    const own = { '.archgate/adrs/HMOD-099-ours.md': 'our decision' };
    const folder = syncedProject({ ...choiceOf('hmod'), ...own });
    writeFiles(folder, choiceOf());

    // ACT
    adr(folder, ['sync']);

    // ASSERT
    expect(adrFiles(folder, 'HMOD')).toEqual(Object.keys(own));
    expect(treeOf(folder)).toMatchObject(own);
    expect(JSON.parse(read(folder, ARCHGATE_CONFIG)).domains).toMatchObject({ 'harness-module': 'HMOD' });
  });
});
