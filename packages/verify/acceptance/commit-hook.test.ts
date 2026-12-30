import { chmodSync, existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  checksRun,
  installHook,
  configure,
  type Project,
  projectOnBranch,
  type Settings,
  tryGit,
  uncommittedProject,
} from './support/stand-in-project.ts';

const CHECKS_OF_A_COMMIT = [
  'archgate check changed-adrs',
  'docs-check',
  'fast-tests of changed files',
  'lint-staged',
  'tsc',
];

const OTHER_LOCKFILE = '{"name":"project","lockfileVersion":3,"packages":{}}\n';

function projectWithHook(settings: Settings = {}): Project {
  const project = projectOnBranch(settings);
  installHook(project, 'pre-commit');
  return project;
}

const lastMessage = (project: Project): string => git(project.folder, 'log', '-1', '--format=%s');

describe('success cases', () => {
  it('accepts a sound commit while the checkout holds broken work', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n', 'tsc.fails': '' });
    git(project.folder, 'add', 'src/sum.ts');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'sound');

    // ASSERT
    expect(commit.status).toBe(0);
    expect(lastMessage(project)).toBe('sound');
    expect(checksRun(project)).toEqual(expect.arrayContaining(CHECKS_OF_A_COMMIT));
    expect(existsSync(join(project.folder, 'tsc.fails'))).toBe(true);
  });

  it('puts the fixes of lint-staged into the commit and checks the fixed files', () => {
    // ARRANGE
    const refusesUntidy = { name: 'tidiness', command: 'grep', args: ['-qx', 'tidy', 'untidy.txt'], plans: ['commit'] };
    const project = projectWithHook({ extraChecks: [refusesUntidy] });
    writeFiles(project.folder, { 'untidy.txt': 'untidy\n' });
    git(project.folder, 'add', 'untidy.txt');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'tidy');

    // ASSERT
    expect(commit.status).toBe(0);
    expect(git(project.folder, 'show', 'HEAD:untidy.txt')).toBe('tidy');
  });
});

describe('failure cases', () => {
  it('refuses a broken commit although the checkout is already repaired', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'tsc.fails': '' });
    git(project.folder, 'add', 'tsc.fails');
    rmSync(join(project.folder, 'tsc.fails'));

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'broken');

    // ASSERT
    expect(commit.status).not.toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(lastMessage(project)).toBe('first');
  });

  it('refuses a commit whose lockfile differs from the installed packages, and runs no check on it', () => {
    // ARRANGE
    const project = projectWithHook();
    const installed = readFileSync(join(project.folder, 'package-lock.json'), 'utf8');
    writeFiles(project.folder, { 'package-lock.json': OTHER_LOCKFILE });
    git(project.folder, 'add', 'package-lock.json');
    writeFiles(project.folder, { 'package-lock.json': installed });

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'lockfile');

    // ASSERT
    expect(commit.status).not.toBe(0);
    expect(commit.stderr).toContain('package-lock.json');
    expect(checksRun(project)).not.toContain('tsc');
    expect(lastMessage(project)).toBe('first');
  });

  it('refuses a commit when a tool of the checkout is not part of it', () => {
    // ARRANGE
    const project = projectWithHook();
    const tool = join(project.folder, 'node_modules/.bin/vitest');
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n', 'tools/vitest': '#!/bin/sh\n' });
    chmodSync(join(project.folder, 'tools/vitest'), 0o755);
    rmSync(tool);
    symlinkSync('../../tools/vitest', tool);
    git(project.folder, 'add', 'src/sum.ts');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'tool');

    // ASSERT
    expect(commit.status).not.toBe(0);
    expect(commit.stderr).toContain('vitest');
    expect(lastMessage(project)).toBe('first');
  });

  it('refuses a commit that lint-staged refuses', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'lint-staged.fails': '', 'src/sum.ts': 'export {};\n' });
    git(project.folder, 'add', 'src/sum.ts');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'refused');

    // ASSERT
    expect(commit.status).not.toBe(0);
    expect(commit.stderr).toContain('lint-staged found a problem');
    expect(lastMessage(project)).toBe('first');
  });

  it('follows the config in the commit and not the one in the checkout', () => {
    // ARRANGE
    const project = projectWithHook();
    const refusing = { name: 'refusing', command: 'sh', args: ['-c', 'exit 1'], plans: ['commit'] };
    configure(project, { extraChecks: [refusing] });
    git(project.folder, 'add', '--all');
    configure(project);

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'refused');

    // ASSERT
    expect(commit.status).not.toBe(0);
    expect(commit.stderr).toContain('refusing');
    expect(lastMessage(project)).toBe('first');
  });
});

describe('edge cases', () => {
  it('judges only the named files when a commit leaves other staged files out', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n', 'tsc.fails': '' });
    git(project.folder, 'add', '--all');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'partial', 'src/sum.ts');

    // ASSERT
    expect(commit.status).toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(git(project.folder, 'show', '--name-only', '--format=', 'HEAD')).toBe('src/sum.ts');
  });

  it('checks the first commit of a repository', () => {
    // ARRANGE
    const project = uncommittedProject();
    installHook(project, 'pre-commit');
    git(project.folder, 'add', '--all');

    // ACT
    const commit = tryGit(project, 'commit', '-m', 'first');

    // ASSERT
    expect(commit.status).toBe(0);
    expect(checksRun(project)).toContain('tsc');
  });
});
