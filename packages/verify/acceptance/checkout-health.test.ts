import { chmodSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CONFIG_FILE,
  git,
  runHancrafted,
  temporaryFolder,
  writeFiles,
} from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { checksRun, projectOnBranch, verify } from './support/stand-in-project.ts';

describe('success cases', () => {
  it('accepts a checkout that has every hook the config names', () => {
    // ARRANGE
    const project = projectOnBranch({ hooks: ['pre-push'] });
    writeFiles(project.folder, { '.githooks/pre-push': '#!/bin/sh\n' });
    chmodSync(join(project.folder, '.githooks/pre-push'), 0o755);
    git(project.folder, 'config', 'core.hooksPath', '.githooks');

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toContain('tsc');
  });
});

describe('failure cases', () => {
  it('runs no check when the packages are not installed', () => {
    // ARRANGE
    const project = projectOnBranch();
    rmSync(join(project.folder, 'node_modules'), { recursive: true });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('node_modules');
    expect(checksRun(project)).toEqual([]);
  });

  it('runs no check when the installed packages are not those of the lockfile', () => {
    // ARRANGE
    const project = projectOnBranch();
    const packages = { 'node_modules/added': { version: '1.0.0' } };
    writeFiles(project.folder, { 'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages }) });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('package-lock.json');
    expect(checksRun(project)).toEqual([]);
  });

  it('runs no check when a hook that the config names is missing', () => {
    // ARRANGE
    const project = projectOnBranch({ hooks: ['pre-commit', 'pre-push'] });
    writeFiles(project.folder, { '.githooks/pre-commit': '#!/bin/sh\n' });
    git(project.folder, 'config', 'core.hooksPath', '.githooks');

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('pre-push');
    expect(checksRun(project)).toEqual([]);
  });

  it.each([
    ['is not valid', '{"hooks": ['],
    ['is not an object', '[]'],
  ])('runs no check and names the config when it %s', (_problem, text) => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { [CONFIG_FILE]: text });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(CONFIG_FILE);
    expect(checksRun(project)).toEqual([]);
  });

  it('runs no check when node_modules is a link to another folder', () => {
    // ARRANGE
    const project = projectOnBranch();
    const elsewhere = join(temporaryFolder(), 'node_modules');
    renameSync(join(project.folder, 'node_modules'), elsewhere);
    symlinkSync(elsewhere, join(project.folder, 'node_modules'));

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('node_modules');
    expect(checksRun(project)).toEqual([]);
  });

  it.each([
    ['core.bare', 'true'],
    ['core.symlinks', 'false'],
  ])('runs no check when git is set to %s=%s', (setting, value) => {
    // ARRANGE
    const project = projectOnBranch();
    git(project.folder, 'config', setting, value);

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(setting);
    expect(checksRun(project)).toEqual([]);
  });

  it('runs no check when an entry of .claude/rules is a copy and not a link', () => {
    // ARRANGE
    const project = projectOnBranch();
    writeFiles(project.folder, { '.claude/rules/copied.md': 'Copied\n' });

    // ACT
    const outcome = verify(project, 'all');

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('copied.md');
    expect(checksRun(project)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('fails in a folder that is in no repository', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(['verify', 'all'], { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('git repository');
  });
});
