import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  CLI,
  git,
  drive,
  fixture,
  driveGroup,
  watch,
  readyFixture,
  reviewFixture,
  GOOD_PAIR,
  advanceBase,
  open,
} from './drive.fixture.ts';
import { DRIVE_USAGE } from './usage.pure.ts';

describe('success cases', () => {
  describe('drive review quotes', () => {
    it('passes a report whose quotes sit on their stated lines', () => {
      // ARRANGE
      const { main, file } = reviewFixture(`## Contradictions\n\n${GOOD_PAIR}\n`);
      // ACT
      const result = driveGroup(main, ['review', 'quotes', file]);
      // ASSERT
      expect(result.status).toBe(0);
    });
  });
  describe('drive pr ready', () => {
    it('marks the PR ready once the base branch is not ahead', () => {
      // ARRANGE
      const { tree, env, calls } = readyFixture();
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, readFileSync(calls, 'utf8').trim()]).toEqual([0, 'gh pr ready 7']);
    });
  });
  describe('drive push', () => {
    it('pushes a branch with no upstream, sets it and prints old..new', () => {
      // ARRANGE
      const { main } = fixture();
      drive(main, 'new', 'feat/x');
      const tree = path.join(main, '.trees', 'feat-x');
      // ACT
      const pushed = driveGroup(tree, ['push']);
      // ASSERT
      expect(pushed.status, pushed.stderr).toBe(0);
      const head = git(tree, 'rev-parse', 'HEAD');
      expect(pushed.stdout).toContain(`✔ pushed feat/x 0000000..${head.slice(0, 7)}`);
      expect(git(tree, 'ls-remote', 'origin', 'refs/heads/feat/x')).toContain(head);
    });
  });
  describe('drive pr watch', () => {
    it('exits 0 with the merge commit when the PR merges', () => {
      // ARRANGE
      // ACT
      const result = watch([open, { ...open, state: 'MERGED', mergeCommit: { oid: 'abc' } }]);
      // ASSERT
      expect([result.status, result.stdout.trim()]).toEqual([0, 'merged abc']);
    });
  });
});

describe('failure cases', () => {
  describe('drive review quotes', () => {
    it('exits non-zero with one line per bad entry', () => {
      // ARRANGE
      const { main, file } = reviewFixture(
        '## Contradictions\n\n- "nope" (rule.md:1) vs "Always" (gone.md:1)\n- loose text\n',
      );
      const expected = [
        expect.stringMatching(/^✖ quote not on rule.md:1 at [0-9a-f]{40}: "nope"$/),
        expect.stringMatching(/^✖ file not found at [0-9a-f]{40}: gone.md$/),
        '✖ malformed entry, expected - "<quote>" (<file>:<line>) vs "<quote>" (<file>:<line>): - loose text',
      ];
      // ACT
      const result = driveGroup(main, ['review', 'quotes', file]);
      // ASSERT
      expect([result.status, result.stderr.trim().split('\n')]).toEqual([1, expected]);
    });
  });
  describe('drive pr ready', () => {
    it('refuses while review.md has a quote that is not on its stated line', () => {
      // ARRANGE
      const { main, tree, env, calls } = readyFixture();
      writeFileSync(
        path.join(main, '.scratch', 'x', 'review.md'),
        '## Contradictions\n\n- "a" (gone.md:1) vs "b" (gone.md:2)\n',
      );
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, result.stderr, existsSync(calls)]).toEqual([
        1,
        expect.stringContaining('.scratch/x/review.md has contradiction quotes that do not check out'),
        false,
      ]);
    });
    it('refuses after a sync that was never pushed, because origin/<Integration branch> still lacks the base commits', () => {
      // ARRANGE
      const { main, tree, env, calls } = readyFixture();
      advanceBase(main);
      git(tree, 'fetch', '-q', 'origin');
      git(tree, 'merge', '-q', '--no-edit', 'origin/main');
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, result.stderr, existsSync(calls)]).toEqual([
        1,
        expect.stringContaining(
          'origin/main has 1 commit origin/feat/x lacks: run drive worktree sync, then drive push',
        ),
        false,
      ]);
    });
    it('refuses a PR body with no `## Intent drift` section and names the fix', () => {
      // ARRANGE
      const { tree, env, calls } = readyFixture({ body: '## Summary' });
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, result.stderr, existsSync(calls)]).toEqual([
        1,
        expect.stringContaining('no `## Intent drift` section'),
        false,
      ]);
    });
    it.each([
      ['gh cannot read the PR', { failing: true }, 'gh pr view 7 failed'],
      ['the PR reports no base branch', { base: "''" }, 'PR 7 reports no base branch'],
    ])('ends with one line, not a stack trace, when %s', (_name, gh, message) => {
      // ARRANGE
      const { tree, env } = readyFixture(gh);
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, result.stderr]).toEqual([1, expect.stringContaining(message)]);
      expect(result.stderr).not.toContain('    at ');
    });
    it('refuses while origin/<base> has commits the Integration branch lacks', () => {
      // ARRANGE
      const { main, tree, env, calls } = readyFixture();
      advanceBase(main);
      // ACT
      const result = driveGroup(tree, ['pr', 'ready', '7'], env);
      // ASSERT
      expect([result.status, result.stderr, existsSync(calls)]).toEqual([
        1,
        expect.stringContaining(
          'origin/main has 1 commit origin/feat/x lacks: run drive worktree sync, then drive push',
        ),
        false,
      ]);
    });
  });
  describe('drive with a group it does not route', () => {
    it('exits non-zero and prints the usage naming every group', () => {
      // ARRANGE
      const expected = `✖ unknown group '--help'; usage: ${DRIVE_USAGE}\n`;
      const outsideAnyRepo = mkdtempSync(path.join(tmpdir(), 'drive-help-'));
      // ACT
      const result = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8', cwd: outsideAnyRepo });
      // ASSERT
      expect(result.status).not.toBe(0);
      expect(result.stderr).toBe(expected);
    });
  });
  describe('drive push', () => {
    it('fails with the reason when the push is rejected', () => {
      // ARRANGE
      const { main, root } = fixture();
      drive(main, 'new', 'feat/x');
      const tree = path.join(main, '.trees', 'feat-x');
      driveGroup(tree, ['push']);
      const other = path.join(root, 'other');
      git(root, 'clone', '-q', path.join(root, 'origin.git'), other);
      git(other, 'checkout', '-q', 'feat/x');
      writeFileSync(path.join(other, 'o.txt'), 'o');
      git(other, 'add', '.');
      git(other, 'commit', '-qm', 'elsewhere');
      git(other, 'push', '-q', 'origin', 'feat/x');
      writeFileSync(path.join(tree, 't.txt'), 't');
      git(tree, 'add', '.');
      git(tree, 'commit', '-qm', 'local');
      // ACT
      const pushed = driveGroup(tree, ['push']);
      // ASSERT
      expect(pushed.status).toBe(1);
      expect(pushed.stderr).toContain('failed');
    });

    it('fails when the remote differs from HEAD although git exited 0', () => {
      // ARRANGE
      const { main, root } = fixture();
      drive(main, 'new', 'feat/x');
      const tree = path.join(main, '.trees', 'feat-x');
      const hooks = path.join(root, 'origin.git', 'hooks');
      mkdirSync(hooks, { recursive: true });
      writeFileSync(path.join(hooks, 'update'), '#!/bin/sh\nexit 0\n', {
        mode: 0o755,
      });
      writeFileSync(path.join(hooks, 'post-receive'), '#!/bin/sh\ngit update-ref refs/heads/feat/x refs/heads/main\n', {
        mode: 0o755,
      });
      writeFileSync(path.join(tree, 't.txt'), 't');
      git(tree, 'add', '.');
      git(tree, 'commit', '-qm', 'local');
      // ACT
      const pushed = driveGroup(tree, ['push']);
      // ASSERT
      expect(pushed.status).toBe(1);
      expect(pushed.stderr).toContain('the push did not land');
    });
  });
  describe('drive pr watch', () => {
    it('exits 2 when the PR closes unmerged', () => {
      // ARRANGE
      const expected = [2, 'closed'];
      // ACT
      const result = watch([open, { ...open, state: 'CLOSED' }]);
      // ASSERT
      expect([result.status, result.stdout.trim()]).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('drive pr watch', () => {
    it('exits 3 with the body of a comment that arrives after the start', () => {
      // ARRANGE
      const expected = [3, 'please change X'];
      // ACT
      const result = watch([open, { ...open, comments: [{ id: 'c1', body: 'please change X' }] }]);
      // ASSERT
      expect([result.status, result.stdout.trim()]).toEqual(expected);
    });
  });
});
