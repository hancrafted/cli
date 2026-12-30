import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  adr,
  adrDocument,
  adrFiles,
  ARCHGATE_CONFIG,
  choiceOf,
  linkTo,
  project,
  syncedProject,
  treeOf,
} from './support/project.ts';

describe('success cases', () => {
  it('passes and writes nothing when the project matches its packs', () => {
    // ARRANGE
    const folder = syncedProject(choiceOf('hmod'));
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(treeOf(folder)).toEqual(before);
  });
});

describe('failure cases', () => {
  it('fails and writes nothing in a project without the packs', () => {
    // ARRANGE
    const folder = project();

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain('.archgate/adrs/HADR-001-');
    expect(treeOf(folder)).toEqual({});
  });

  it('names each file that differs and leaves it as it is', () => {
    // ARRANGE
    const folder = syncedProject();
    const edited = adrDocument(folder, 'HADR-001');
    const [deleted] = adrFiles(folder, 'HTEST-001').filter((path) => path.endsWith('.rules.ts'));
    const link = linkTo(folder, adrDocument(folder, 'HCODE-003')) ?? '';
    const untouched = adrDocument(folder, 'HADR-002');
    writeFiles(folder, { [edited]: 'edited by hand', [ARCHGATE_CONFIG]: '{ "domains": {} }' });
    for (const path of [deleted, link]) rmSync(join(folder, path));
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    for (const path of [edited, deleted, link, ARCHGATE_CONFIG]) expect(outcome.stderr).toContain(path);
    expect(outcome.stderr).not.toContain(untouched);
    expect(treeOf(folder)).toEqual(before);
  });

  it('fails for a file of the project where a link belongs and names it', () => {
    // ARRANGE
    const folder = syncedProject();
    const link = linkTo(folder, adrDocument(folder, 'HADR-001')) ?? '';
    rmSync(join(folder, link));
    writeFiles(folder, { [link]: 'notes of the project' });

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(link);
  });

  it('names the files that a dropped pack left behind', () => {
    // ARRANGE
    const folder = syncedProject(choiceOf('hmod'));
    const document = adrDocument(folder, 'HMOD-001');
    writeFiles(folder, choiceOf());
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain(document);
    expect(treeOf(folder)).toEqual(before);
  });
});

describe('edge cases', () => {
  it('ignores the files that the project owns', () => {
    // ARRANGE
    const folder = syncedProject();
    writeFiles(folder, {
      '.archgate/adrs/ARCH-001-ours.md': 'our decision',
      '.archgate/adrs/HADR-099-ours.md': 'our decision in a domain of a pack',
      '.claude/rules/ours.md': 'our rule',
    });

    // ACT
    const outcome = adr(folder, ['sync', '--check']);

    // ASSERT
    expect(outcome.status).toBe(0);
  });

  it('does not record the pack that --pack names', () => {
    // ARRANGE
    const folder = syncedProject();
    const before = treeOf(folder);

    // ACT
    const outcome = adr(folder, ['sync', '--check', '--pack', 'hmod']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stderr).toContain('.archgate/adrs/HMOD-001-');
    expect(treeOf(folder)).toEqual(before);
  });
});
