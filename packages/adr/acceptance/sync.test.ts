import { chmodSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONFIG_FILE, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  adr,
  adrDocument,
  adrFiles,
  ARCHGATE_CONFIG,
  CHOICE_KEY,
  domainsOf,
  linkTo,
  missingImports,
  project,
  read,
  syncedProject,
  treeOf,
} from './support/project.ts';

describe('success cases', () => {
  it('installs the core ADRs with their rules, domains and links into an empty project', () => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    const document = adrDocument(folder, 'HADR-001');
    expect(outcome.status).toBe(0);
    expect(read(folder, document)).toMatch(/^---\n[^]*?\nid: HADR-001\n/);
    expect(adrFiles(folder, 'HADR-001').some((path) => path.endsWith('.rules.ts'))).toBe(true);
    expect(linkTo(folder, document)).toBeDefined();
    expect(domainsOf(folder)).toMatchObject({ 'harness-adr': 'HADR', 'harness-test': 'HTEST' });
  });

  it('installs every ADR of the core pack, and each rule with a test that finds its imports', () => {
    // ARRANGE
    const folder = syncedProject();
    const known = ['HADR-001', 'HADR-006', 'HCODE-003', 'HDEP-002', 'HTEST-001', 'HTEST-003'];

    // ACT
    const listing = adr(folder, ['packs', 'list']).stdout;

    // ASSERT
    const [core] = listing.split(/^hmod\b/m);
    const listed = core.match(/\b[A-Z]+-\d{3}\b/g) ?? [];
    const files = listed.flatMap((id) => adrFiles(folder, id));
    const rules = files.filter((path) => path.endsWith('.rules.ts'));
    const tests = files.filter((path) => path.endsWith('.rules.test.ts'));
    expect(listed).toEqual(expect.arrayContaining(known));
    expect(listed.filter((id) => !adrFiles(folder, id).some((path) => path.endsWith('.md')))).toEqual([]);
    expect(tests).toEqual(rules.map((path) => path.replace('.rules.ts', '.rules.test.ts')));
    expect(tests.flatMap((path) => missingImports(folder, path))).toEqual([]);
  });

  it('changes nothing and reports no file when it runs a second time', () => {
    // ARRANGE
    const folder = syncedProject();
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).not.toContain('HADR-001');
    expect(treeOf(folder)).toEqual(before);
  });

  it('restores a shipped ADR that was edited, a rule that was deleted and a link that was deleted', () => {
    // ARRANGE
    const folder = syncedProject();
    const before = treeOf(folder);
    const document = adrDocument(folder, 'HADR-001');
    const [rule] = adrFiles(folder, 'HTEST-001').filter((path) => path.endsWith('.rules.ts'));
    const link = linkTo(folder, document) ?? '';
    writeFiles(folder, { [document]: 'edited by hand' });
    for (const path of [rule, link]) rmSync(join(folder, path));

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(treeOf(folder)).toEqual(before);
    for (const path of [document, rule, link]) expect(outcome.stdout).toContain(path);
  });
});

describe('failure cases', () => {
  it('refuses as a whole when a file of the project is where a link belongs', () => {
    // ARRANGE
    const folder = syncedProject();
    const document = adrDocument(folder, 'HADR-001');
    const link = linkTo(folder, document) ?? '';
    rmSync(join(folder, link));
    writeFiles(folder, { [link]: 'notes of the project', [document]: 'edited by hand' });
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(link);
    expect(treeOf(folder)).toEqual(before);
  });

  it.each([
    ['is no valid config', CONFIG_FILE, `{ "${CHOICE_KEY}": [`],
    ['holds a pack choice that is no list', CONFIG_FILE, `{ "${CHOICE_KEY}": "hmod" }`],
    ['is no JSON object', ARCHGATE_CONFIG, '[]'],
  ])('fails and changes nothing when a config file %s (%s)', (_problem, path, text) => {
    // ARRANGE
    const folder = project({ [path]: text });
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBeGreaterThan(0);
    expect(outcome.stderr).toContain(path);
    expect(treeOf(folder)).toEqual(before);
  });

  it('refuses a folder that is no project and leaves it empty', () => {
    // ARRANGE
    const folder = temporaryFolder();

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(2);
    expect(outcome.stderr).toContain(folder);
    expect(treeOf(folder)).toEqual({});
  });

  it('exits with 3 when it cannot write', () => {
    // ARRANGE
    const folder = project({ '.archgate/adrs/ARCH-001-ours.md': 'our decision' });
    chmodSync(join(folder, '.archgate/adrs'), 0o555);

    // ACT
    const outcome = adr(folder, ['sync']);
    chmodSync(join(folder, '.archgate/adrs'), 0o755);

    // ASSERT
    expect(outcome.status).toBe(3);
  });
});

describe('edge cases', () => {
  it('makes no project of its own out of a folder inside a project', () => {
    // ARRANGE
    const root = project({ 'packages/part/notes.txt': 'notes' });
    const inside = join(root, 'packages/part');

    // ACT
    adr(inside, ['sync']);

    // ASSERT
    expect(treeOf(inside)).toEqual({ 'notes.txt': 'notes' });
  });

  it('leaves the ADRs, rules and links alone that the project owns', () => {
    // ARRANGE
    const own = {
      '.archgate/adrs/ARCH-001-ours.md': 'our decision',
      '.archgate/adrs/ARCH-001-ours.rules.ts': 'export default {};',
      '.archgate/adrs/HADR-099-ours.md': 'our decision in a domain of a pack',
      '.claude/rules/ours.md': 'our rule',
      'src/main.ts': 'export {};',
    };
    const folder = project(own);
    symlinkSync('../../.archgate/adrs/ARCH-001-ours.md', join(folder, '.claude/rules/arch-001-ours.md'));

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(treeOf(folder)).toMatchObject({
      ...own,
      '.claude/rules/arch-001-ours.md': '../../.archgate/adrs/ARCH-001-ours.md',
    });
  });

  it('keeps what the project wrote into the config of archgate', () => {
    // ARRANGE
    const config = { domains: { architecture: 'ARCH' }, baseBranch: 'origin/main' };
    const folder = project({ [ARCHGATE_CONFIG]: JSON.stringify(config) });

    // ACT
    adr(folder, ['sync']);

    // ASSERT
    expect(JSON.parse(read(folder, ARCHGATE_CONFIG))).toMatchObject({
      domains: { architecture: 'ARCH', 'harness-adr': 'HADR' },
      baseBranch: 'origin/main',
    });
  });

  it('writes the types for rules once and then leaves the version of the project alone', () => {
    // ARRANGE
    const folder = syncedProject();
    const types = '.archgate/rules.d.ts';
    const shipped = read(folder, types);
    const changed = `${shipped}\ndeclare const ours: true;\n`;
    writeFiles(folder, { [types]: changed });

    // ACT
    const outcome = adr(folder, ['sync']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(shipped).not.toBe('');
    expect(read(folder, types)).toBe(changed);
  });

  it('corrects a link that leads to another ADR', () => {
    // ARRANGE
    const folder = syncedProject();
    const before = treeOf(folder);
    const link = linkTo(folder, adrDocument(folder, 'HADR-001')) ?? '';
    rmSync(join(folder, link));
    symlinkSync(join('../..', adrDocument(folder, 'HADR-002')), join(folder, link));

    // ACT
    adr(folder, ['sync']);

    // ASSERT
    expect(treeOf(folder)).toEqual(before);
  });
});
