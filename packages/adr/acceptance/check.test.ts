import { describe, expect, it } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { installArchgate, installArchgateThatExits, VIOLATION } from './support/archgate.ts';
import { adr, installTool, project } from './support/project.ts';

const DECISION = { '.archgate/adrs/ARCH-001-ours.md': 'our decision' };

function checkedProject(notes: string): string {
  const folder = project({ ...DECISION, '.gitignore': 'node_modules\n', 'notes.txt': notes });
  installArchgate(folder);
  git(folder, 'add', '.');
  git(folder, 'commit', '--quiet', '--message', 'start');
  return folder;
}

describe('success cases', () => {
  it('passes for a project that follows its ADRs and shows the report of archgate', () => {
    // ARRANGE
    const folder = checkedProject('allowed');

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('judged: notes.txt');
  });

  it.each([
    ['allowed', 0, { pass: true }],
    [VIOLATION, 1, { pass: false }],
  ])('prints only the JSON of archgate with --output json (%s)', (notes, status, report) => {
    // ARRANGE
    const folder = checkedProject(notes);

    // ACT
    const outcome = adr(folder, ['check', '--output', 'json']);

    // ASSERT
    expect(outcome.status).toBe(status);
    expect(JSON.parse(outcome.stdout)).toEqual(report);
  });

  it('hands the ref after --base to archgate', () => {
    // ARRANGE
    const folder = checkedProject(VIOLATION);
    git(folder, 'tag', 'start');
    writeFiles(folder, { 'added.txt': 'allowed' });
    git(folder, 'add', '.');
    git(folder, 'commit', '--quiet', '--message', 'add');

    // ACT
    const outcome = adr(folder, ['check', '--base', 'start']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('judged: added.txt\n');
  });
});

describe('failure cases', () => {
  it('fails for a violation, shows it and leads to the ADRs', () => {
    // ARRANGE
    const folder = checkedProject(VIOLATION);

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('violations: notes.txt');
    expect(outcome.stderr).toContain('.archgate/adrs');
  });

  it('exits with 3 and names archgate when it is installed nowhere', () => {
    // ARRANGE
    const folder = project(DECISION);
    const env = { PATH: temporaryFolder() };

    // ACT
    const outcome = adr(folder, ['check'], env);

    // ASSERT
    expect(outcome.status).toBe(3);
    expect(outcome.stderr).toContain('archgate is not installed');
  });

  it('exits with 3 when archgate itself cannot run', () => {
    // ARRANGE
    const folder = project(DECISION);
    installArchgateThatExits(folder, 127);

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBe(3);
  });

  it('does not pass when a rule crashed, which archgate reports with 2', () => {
    // ARRANGE
    const folder = project(DECISION);
    installArchgateThatExits(folder, 2);

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBeGreaterThan(0);
  });

  it('does not pass in a project without ADRs and names the command that adds them', () => {
    // ARRANGE
    const folder = project();
    installArchgateThatExits(folder, 0);

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBeGreaterThan(0);
    expect(outcome.stderr).toContain('hancrafted adr sync');
  });
});

describe('edge cases', () => {
  it('judges every file without --base, also those that the branch did not change', () => {
    // ARRANGE
    const folder = checkedProject(VIOLATION);
    git(folder, 'switch', '--quiet', '--create', 'topic');
    writeFiles(folder, { 'added.txt': 'allowed' });
    git(folder, 'add', '.');
    git(folder, 'commit', '--quiet', '--message', 'add');

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('violations: notes.txt');
  });

  it('runs the archgate that the project installed and not the one on PATH', () => {
    // ARRANGE
    const folder = checkedProject('allowed');
    const elsewhere = temporaryFolder();
    installTool(elsewhere, 'archgate', '#!/bin/sh\necho "from PATH"\n');
    const env = { PATH: `${elsewhere}:${process.env.PATH}` };

    // ACT
    const outcomes = [adr(folder, ['check'], env), adr(project(DECISION), ['check'], env)];

    // ASSERT
    expect(outcomes[0].stdout).toContain('judged: notes.txt');
    expect(outcomes[1].stdout).toContain('from PATH');
  });
});
