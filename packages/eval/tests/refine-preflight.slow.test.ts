import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, makeDir, runBash, writeTree } from '../skills/refine/scripts/test-helpers.ts';

function remoteWithClone() {
  const root = makeDir('preflight');
  const bare = join(root, 'remote.git');
  const clone = join(root, 'clone');
  const seed = join(root, 'seed');
  git(root, ['init', '-q', '--bare', '-b', 'main', bare]);
  git(root, ['clone', '-q', bare, seed]);
  writeTree(seed, { 'src/a.txt': 'one\n' });
  git(seed, ['add', '.']);
  git(seed, ['commit', '-q', '-m', 'first']);
  git(seed, ['push', '-q', 'origin', 'HEAD:main']);
  git(root, ['clone', '-q', bare, clone]);
  return { bare, clone, seed };
}

function advance(seed: string, content: string): void {
  writeTree(seed, { 'src/a.txt': content });
  git(seed, ['commit', '-q', '-am', 'next']);
  git(seed, ['push', '-q', 'origin', 'HEAD:main']);
}

describe('success cases', () => {
  it('adds a detached worktree of origin/<base> and prints its path', () => {
    // ARRANGE
    const { clone, seed } = remoteWithClone();
    advance(seed, 'two\n');
    const expectedTip = git(seed, ['rev-parse', 'HEAD']);
    // ACT
    const result = runBash('preflight.sh', ['main', 'abc'], clone);
    // ASSERT
    const path = result.stdout.trim();
    expect(result.code).toBe(0);
    expect(path.endsWith('.worktrees/refine-abc')).toBe(true);
    expect(readFileSync(join(path, 'src/a.txt'), 'utf8')).toBe('two\n');
    expect(git(path, ['rev-parse', 'HEAD'])).toBe(expectedTip);
    expect(git(path, ['status', '--porcelain=v1', '-b'])).toContain('HEAD (no branch)');
  });

  it('sets core.longpaths true', () => {
    // ARRANGE
    const { clone } = remoteWithClone();
    // ACT
    runBash('preflight.sh', ['main', 'abc'], clone);
    // ASSERT
    expect(git(clone, ['config', '--get', 'core.longpaths'])).toBe('true');
  });

  it('refreshes an existing worktree to the new origin tip', () => {
    // ARRANGE
    const { clone, seed } = remoteWithClone();
    const first = runBash('preflight.sh', ['main', 'abc'], clone).stdout.trim();
    advance(seed, 'three\n');
    // ACT
    const second = runBash('preflight.sh', ['main', 'abc'], clone);
    // ASSERT
    expect(second.code).toBe(0);
    expect(second.stdout.trim()).toBe(first);
    expect(readFileSync(join(first, 'src/a.txt'), 'utf8')).toBe('three\n');
  });
});

describe('failure cases', () => {
  it('fails for a base the remote does not have', () => {
    // ARRANGE
    const { clone } = remoteWithClone();
    // ACT
    const result = runBash('preflight.sh', ['nope', 'abc'], clone);
    // ASSERT
    expect(result.code).toBe(1);
    expect(existsSync(join(clone, '.worktrees/refine-abc'))).toBe(false);
  });

  it('refuses a call without a slug', () => {
    // ARRANGE
    const { clone } = remoteWithClone();
    // ACT
    const result = runBash('preflight.sh', ['main'], clone);
    // ASSERT
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Usage');
  });

  it('refuses a slug that escapes the worktrees folder', () => {
    // ARRANGE
    const { clone } = remoteWithClone();
    // ACT
    const result = runBash('preflight.sh', ['main', '../evil'], clone);
    // ASSERT
    expect(result.code).toBe(2);
  });
});

describe('edge cases', () => {
  it('never touches the current checkout', () => {
    // ARRANGE
    const { clone, seed } = remoteWithClone();
    writeTree(clone, { 'dirty.txt': 'wip\n' });
    const headBefore = git(clone, ['rev-parse', 'HEAD']);
    const branchBefore = git(clone, ['branch', '--show-current']);
    const statusBefore = git(clone, ['status', '--porcelain']);
    advance(seed, 'two\n');
    // ACT
    runBash('preflight.sh', ['main', 'abc'], clone);
    // ASSERT
    expect(git(clone, ['rev-parse', 'HEAD'])).toBe(headBefore);
    expect(git(clone, ['branch', '--show-current'])).toBe(branchBefore);
    const statusAfter = git(clone, ['status', '--porcelain'])
      .split('\n')
      .filter((line) => !line.includes('.worktrees'));
    expect(statusAfter.join('\n')).toBe(statusBefore);
    expect(readFileSync(join(clone, 'src/a.txt'), 'utf8')).toBe('one\n');
  });

  it('resets a worktree whose files were edited', () => {
    // ARRANGE
    const { clone } = remoteWithClone();
    const path = runBash('preflight.sh', ['main', 'abc'], clone).stdout.trim();
    writeTree(path, { 'src/a.txt': 'tampered\n' });
    // ACT
    runBash('preflight.sh', ['main', 'abc'], clone);
    // ASSERT
    expect(readFileSync(join(path, 'src/a.txt'), 'utf8')).toBe('one\n');
  });
});
