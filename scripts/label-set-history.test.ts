import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GIT_IDENTITY, GIT_ISOLATION } from './adopter-eval-environment.ts';
import { historyOf } from './label-set-history.ts';
import { domainsOf } from './label-set.ts';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function clone() {
  const folder = mkdtempSync(join(tmpdir(), 'label-set-'));
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }));
  const kept = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  const env = { ...Object.fromEntries(kept), ...GIT_ISOLATION };
  const git = (...args: string[]): string =>
    execFileSync('git', [...GIT_IDENTITY, ...args], { cwd: folder, env, encoding: 'utf8' }).trim();
  const commit = (message: string, files: Readonly<Record<string, string>>): void => {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), text);
    }
    git('add', '--all');
    git('commit', '--quiet', '-m', message);
  };
  git('init', '--quiet', '--initial-branch=main');
  return { folder, git, commit };
}

const read = (folder: string, revision = 'main') => historyOf({ repo: 'skills', folder, revision, issues: [] });

describe('success cases', () => {
  it('reads each commit with its files and the skills that it holds', () => {
    // ARRANGE
    const { folder, commit } = clone();
    commit('feat: first', { 'skills/refine/SKILL.md': 'a\nb\n', 'evals/refine/case.ts': 'c\n' });
    const expected = {
      message: 'feat: first\n',
      skills: ['refine'],
      files: [
        { path: 'evals/refine/case.ts', lines: 1 },
        { path: 'skills/refine/SKILL.md', lines: 2 },
      ],
    };
    // ACT
    const actual = read(folder);
    // ASSERT
    expect(actual.commits).toEqual([expect.objectContaining(expected)]);
  });
});

describe('failure cases', () => {
  it('refuses a revision that the clone does not have', () => {
    // ARRANGE
    const { folder, commit } = clone();
    commit('feat: first', { a: 'a' });
    // ACT
    const actual = () => read(folder, 'missing');
    // ASSERT
    expect(actual).toThrow('missing');
  });
});

describe('edge cases', () => {
  it('reads the clone and not the repository that a git hook names', () => {
    // ARRANGE
    const { folder, commit } = clone();
    commit('feat: first', { a: 'a' });
    const clonePlace = JSON.stringify({ repo: 'skills', folder, revision: 'main', issues: [] });
    const module = JSON.stringify(new URL('label-set-history.ts', import.meta.url).href);
    const code = `const { historyOf } = await import(${module}); console.log(historyOf(${clonePlace}).commits.length);`;
    const env = { ...process.env, GIT_DIR: join(folder, 'missing') };
    // ACT
    const actual = execFileSync(process.execPath, ['--input-type=module', '--eval', code], { env, encoding: 'utf8' });
    // ASSERT
    expect(actual).toBe('1\n');
  });

  it('leaves out a merge commit, also one that changes files of its own', () => {
    // ARRANGE
    const { folder, git, commit } = clone();
    commit('chore: base', { a: 'a' });
    git('switch', '--quiet', '-c', 'side');
    commit('feat: side', { b: 'b' });
    git('switch', '--quiet', 'main');
    commit('fix: main', { c: 'c' });
    git('merge', '--quiet', '--no-ff', '--no-commit', 'side');
    commit('feat: the merge', { d: 'd' });
    // ACT
    const actual = read(folder);
    // ASSERT
    expect(actual.commits.map(({ message }) => message.trim()).toSorted()).toEqual([
      'chore: base',
      'feat: side',
      'fix: main',
    ]);
  });

  it('gives the eval folder of a skill to eval in a commit from before the skill', () => {
    // ARRANGE
    const { folder, commit } = clone();
    commit('feat: evals first', { 'evals/refine/case.ts': 'a\n' });
    commit('feat: skill', { 'skills/refine/SKILL.md': 'b\n', 'evals/refine/case.ts': 'c\n' });
    // ACT
    const actual = read(folder).commits.map((each) => domainsOf('skills', [each]).must);
    // ASSERT
    expect(actual).toEqual([['skills'], ['eval']]);
  });
});
