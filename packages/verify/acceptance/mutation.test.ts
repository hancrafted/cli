import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { checksRun, installTool, type Project, projectOnBranch, verify } from './support/stand-in-project.ts';

function projectWithFallow(exitCode: number, config: object = {}): Project {
  const project = projectOnBranch(config);
  installTool(project, 'fallow', `#!/bin/sh\necho "$*" >> "${project.log}"\nexit ${exitCode}\n`);
  return project;
}

describe('success cases', () => {
  it('passes the gate when fallow accepts the score that the config asks for', () => {
    // ARRANGE
    const project = projectWithFallow(0, { mutationMinScore: 75 });

    // ACT
    const outcome = verify(project, 'mutation', '--gate');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual([expect.stringContaining('--min-score 75')]);
  });

  it('mutates only what changed since the base branch without --gate', () => {
    // ARRANGE
    const project = projectWithFallow(0);
    const base = git(project.folder, 'rev-parse', 'main');
    writeFiles(project.folder, { 'src/sum.ts': 'export {};\n' });
    git(project.folder, 'commit', '--quiet', '--all', '-m', 'code');

    // ACT
    const outcome = verify(project, 'mutation');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toEqual([expect.stringContaining(`--base ${base}`)]);
  });
});

describe('failure cases', () => {
  it('fails the gate with 1 when the score is too low', () => {
    // ARRANGE
    const project = projectWithFallow(1);

    // ACT
    const outcome = verify(project, 'mutation', '--gate');

    // ASSERT
    expect(outcome.status).toBe(1);
  });
});

describe('edge cases', () => {
  it.each([
    ['the score is low', 1],
    ['fallow itself fails', 2],
  ])('never blocks without --gate, also when %s', (_reason, exitCode) => {
    // ARRANGE
    const project = projectWithFallow(exitCode);

    // ACT
    const outcome = verify(project, 'mutation');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(checksRun(project)).toHaveLength(1);
  });
});
