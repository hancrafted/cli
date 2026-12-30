import { describe, expect, it } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { installArchgate, installArchgateThatRuns, VIOLATION } from './support/archgate.ts';
import { adr, installTool, project } from './support/project.ts';

const DECISION = { '.archgate/adrs/ARCH-001-ours.md': 'our decision' };

function checkedProject(notes: string): string {
  const folder = project({ ...DECISION, '.gitignore': 'node_modules\n', 'notes.txt': notes });
  installArchgate(folder);
  git(folder, 'add', '.');
  git(folder, 'commit', '--quiet', '--message', 'start');
  return folder;
}

function projectWithArchgate(script: string): string {
  const folder = project(DECISION);
  installArchgateThatRuns(folder, script);
  return folder;
}

function projectWithOldViolation(): string {
  const folder = checkedProject(VIOLATION);
  git(folder, 'tag', 'start');
  git(folder, 'switch', '--quiet', '--create', 'topic');
  writeFiles(folder, { 'added.md': 'outside the scope of the ADR' });
  git(folder, 'add', '.');
  git(folder, 'commit', '--quiet', '--message', 'add');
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

  it('hands the ref after --base to archgate, which then skips an ADR without a changed file', () => {
    // ARRANGE
    const folder = projectWithOldViolation();

    // ACT
    const outcome = adr(folder, ['check', '--base', 'start']);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('judged: \n');
  });

  it('shows what archgate writes to stderr', () => {
    // ARRANGE
    const folder = projectWithArchgate('echo "cannot read a rule" >&2');

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.stderr).toContain('cannot read a rule');
  });

  it('hands the home folder to archgate, which keeps its binary there', () => {
    // ARRANGE
    const folder = projectWithArchgate('echo "home: $HOME"');
    const home = temporaryFolder();

    // ACT
    const outcome = adr(folder, ['check'], { HOME: home });

    // ASSERT
    expect(outcome.stdout).toContain(`home: ${home}\n`);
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
    expect(outcome.stderr).toContain('archgate');
  });

  it.each([
    ['cannot run', 'exit 127'],
    ['is killed', 'kill -9 $$'],
    ['is too old to know --output', `echo "error: unknown option '--output'" >&2; exit 1`],
  ])('exits with 3 when archgate %s', (_problem, script) => {
    // ARRANGE
    const folder = projectWithArchgate(script);

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBe(3);
  });

  it('does not pass when a rule crashed, which archgate reports with 2', () => {
    // ARRANGE
    const folder = projectWithArchgate('exit 2');

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBeGreaterThan(0);
  });

  it('does not pass in a project without ADRs and names the command that adds them', () => {
    // ARRANGE
    const folder = project();
    installArchgateThatRuns(folder, 'exit 0');

    // ACT
    const outcome = adr(folder, ['check']);

    // ASSERT
    expect(outcome.status).toBeGreaterThan(0);
    expect(outcome.stderr).toContain('hancrafted adr sync');
  });
});

describe('edge cases', () => {
  it('judges every ADR without --base, also one whose files the branch did not change', () => {
    // ARRANGE
    const folder = projectWithOldViolation();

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
