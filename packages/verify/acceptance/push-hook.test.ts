import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  addRemote,
  checksRun,
  commitAll,
  installHook,
  type Project,
  projectOnBranch,
  tryGit,
} from './support/stand-in-project.ts';

const OTHER_LOCKFILE = '{"name":"project","lockfileVersion":3,"packages":{}}\n';

function projectWithHook(): Project {
  const project = projectOnBranch();
  addRemote(project);
  installHook(project, 'pre-push');
  return project;
}

function commitBrokenBranch(project: Project): void {
  git(project.folder, 'checkout', '--quiet', '-b', 'broken');
  writeFiles(project.folder, { 'tsc.fails': '' });
  commitAll(project, 'broken');
  git(project.folder, 'checkout', '--quiet', 'topic');
}

const pushedRefs = (project: Project): string[] =>
  git(project.remote, 'for-each-ref', '--format=%(refname:short)').split('\n').filter(Boolean);

describe('success cases', () => {
  it('pushes a sound commit while the checkout holds broken work', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'tsc.fails': '' });

    // ACT
    const push = tryGit(project, 'push', 'origin', 'topic');

    // ASSERT
    expect(push.status).toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(pushedRefs(project)).toEqual(['topic']);
  });

  it('leaves the checkout as it was and no worktree behind', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'notes.txt': 'unfinished\n' });

    // ACT
    tryGit(project, 'push', 'origin', 'topic');

    // ASSERT
    expect(checksRun(project)).toContain('tsc');
    expect(git(project.folder, 'worktree', 'list').split('\n')).toHaveLength(1);
    expect(git(project.folder, 'status', '--porcelain')).toBe('?? notes.txt');
  });
});

describe('failure cases', () => {
  it('refuses a broken commit of another branch although the checkout is sound', () => {
    // ARRANGE
    const project = projectWithHook();
    commitBrokenBranch(project);

    // ACT
    const push = tryGit(project, 'push', 'origin', 'broken');

    // ASSERT
    expect(push.status).not.toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(pushedRefs(project)).toEqual([]);
  });

  it('refuses the whole push when one of its commits is broken', () => {
    // ARRANGE
    const project = projectWithHook();
    commitBrokenBranch(project);

    // ACT
    const push = tryGit(project, 'push', 'origin', 'topic', 'broken');

    // ASSERT
    expect(push.status).not.toBe(0);
    expect(pushedRefs(project)).toEqual([]);
  });

  it('refuses a commit whose lockfile differs from the installed packages, and runs no check on it', () => {
    // ARRANGE
    const project = projectWithHook();
    writeFiles(project.folder, { 'package-lock.json': OTHER_LOCKFILE });

    // ACT
    const push = tryGit(project, 'push', 'origin', 'topic');

    // ASSERT
    expect(push.status).not.toBe(0);
    expect(push.stderr).toContain('package-lock.json');
    expect(checksRun(project)).toEqual([]);
    expect(pushedRefs(project)).toEqual([]);
  });
});

describe('edge cases', () => {
  it('refuses an annotated tag of a broken commit', () => {
    // ARRANGE
    const project = projectWithHook();
    commitBrokenBranch(project);
    git(project.folder, 'tag', '--annotate', 'v1', '-m', 'v1', 'broken');

    // ACT
    const push = tryGit(project, 'push', 'origin', 'v1');

    // ASSERT
    expect(push.status).not.toBe(0);
    expect(checksRun(project)).toContain('tsc');
    expect(pushedRefs(project)).toEqual([]);
  });

  it('checks nothing for a push that only deletes a branch', () => {
    // ARRANGE
    const project = projectWithHook();
    git(project.folder, 'push', '--quiet', '--no-verify', 'origin', 'topic');

    // ACT
    const push = tryGit(project, 'push', 'origin', '--delete', 'topic');

    // ASSERT
    expect(push.status).toBe(0);
    expect(checksRun(project)).toEqual([]);
    expect(pushedRefs(project)).toEqual([]);
  });
});
