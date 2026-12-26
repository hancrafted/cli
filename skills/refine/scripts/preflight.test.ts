import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { git, makeDir, runBash, writeTree } from './test-helpers.ts';

const BRANCH = 'feat/wc-7-json-flag';

function clone(): string {
  const origin = makeDir('preflight-origin');
  git(origin, ['init', '--quiet', '--initial-branch=main']);
  writeTree(origin, { 'which.txt': 'base\n' });
  git(origin, ['add', '.']);
  git(origin, ['commit', '--quiet', '-m', 'base']);
  git(origin, ['checkout', '--quiet', '-b', BRANCH]);
  writeTree(origin, { 'which.txt': 'feature\n' });
  git(origin, ['commit', '--quiet', '-am', 'feature']);
  git(origin, ['checkout', '--quiet', 'main']);
  const work = makeDir('preflight-work');
  git(work, ['clone', '--quiet', origin, '.']);
  return work;
}

const checkedOut = (stdout: string): string => readFileSync(join(stdout.trim(), 'which.txt'), 'utf8');

describe('success cases', () => {
  it('checks out the base branch when no branch is given', () => {
    // ARRANGE
    const work = clone();

    // ACT
    const result = runBash('preflight.sh', ['main', 'session-a'], work);

    // ASSERT
    expect(result.code).toBe(0);
    expect(checkedOut(result.stdout)).toBe('base\n');
  });

  it('checks out the linked branch instead of the base when one is given', () => {
    // ARRANGE
    const work = clone();

    // ACT
    const result = runBash('preflight.sh', ['main', 'session-a', BRANCH], work);

    // ASSERT
    expect(result.code).toBe(0);
    expect(checkedOut(result.stdout)).toBe('feature\n');
  });

  it('moves a Session checkout from the base to the linked branch on a second run', () => {
    // ARRANGE
    const work = clone();
    runBash('preflight.sh', ['main', 'session-a'], work);

    // ACT
    const result = runBash('preflight.sh', ['main', 'session-a', BRANCH], work);

    // ASSERT
    expect(checkedOut(result.stdout)).toBe('feature\n');
  });
});

describe('failure cases', () => {
  it('exits 1 naming the branch when the linked branch is not on origin', () => {
    // ARRANGE
    const work = clone();

    // ACT
    const result = runBash('preflight.sh', ['main', 'session-a', 'feat/missing'], work);

    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('origin/feat/missing');
    expect(existsSync(join(work, '.worktrees', 'refine-session-a'))).toBe(false);
  });

  it('exits 2 with usage when given four arguments', () => {
    // ARRANGE
    const work = clone();
    const usageExit = 2;

    // ACT
    const result = runBash('preflight.sh', ['main', 'session-a', BRANCH, 'extra'], work);

    // ASSERT
    expect(result.code).toBe(usageExit);
    expect(result.stderr).toContain('Usage');
  });
});

describe('edge cases', () => {
  it('returns the same Session checkout path on a second run for the base', () => {
    // ARRANGE
    const work = clone();
    const first = runBash('preflight.sh', ['main', 'session-a'], work);

    // ACT
    const second = runBash('preflight.sh', ['main', 'session-a'], work);

    // ASSERT
    expect(second.stdout).toBe(first.stdout);
  });
});
