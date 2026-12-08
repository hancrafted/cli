import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createWorkspace } from './workspace.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'workspace-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

function repoWithTwoRefs(): { root: string; first: string; second: string } {
  const root = mkdtempSync(path.join(scratch, 'repo-'));
  git(root, 'init', '-q');
  mkdirSync(path.join(root, 'skills/refine'), { recursive: true });
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'version one\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'one');
  const first = git(root, 'rev-parse', 'HEAD');
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'version two\n');
  git(root, 'commit', '-q', '-am', 'two');
  return { root, first, second: git(root, 'rev-parse', 'HEAD') };
}

function fixtureDir(): string {
  const dir = mkdtempSync(path.join(scratch, 'fixture-'));
  mkdirSync(path.join(dir, 'docs/agents/skill-home/refine/local'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/agents/skill-home/refine/local/calibration.md'), 'profile\n');
  return dir;
}

describe('createWorkspace', () => {
  describe('success cases', () => {
    it('installs the skill as it was at the given ref, not as it is now', async () => {
      // ARRANGE
      const { root, first } = repoWithTwoRefs();

      // ACT
      const workspace = await createWorkspace({
        repoRoot: root,
        skill: 'refine',
        ref: first,
        skillDir: '.claude/skills',
      });
      const installed = readFileSync(path.join(workspace.root, '.claude/skills/refine/SKILL.md'), 'utf8');
      await workspace.remove();

      // ASSERT
      expect(installed).toBe('version one\n');
    });

    it('copies the fixture over the workspace root', async () => {
      // ARRANGE
      const { root, second } = repoWithTwoRefs();
      const fixture = fixtureDir();

      // ACT
      const workspace = await createWorkspace({
        repoRoot: root,
        skill: 'refine',
        ref: second,
        skillDir: '.claude/skills',
        fixture,
      });
      const profile = readFileSync(
        path.join(workspace.root, 'docs/agents/skill-home/refine/local/calibration.md'),
        'utf8',
      );
      await workspace.remove();

      // ASSERT
      expect(profile).toBe('profile\n');
    });

    it('removes the whole workspace', async () => {
      // ARRANGE
      const { root, second } = repoWithTwoRefs();
      const workspace = await createWorkspace({
        repoRoot: root,
        skill: 'refine',
        ref: second,
        skillDir: '.claude/skills',
      });

      // ACT
      await workspace.remove();

      // ASSERT
      expect(existsSync(workspace.root)).toBe(false);
    });

    it('snapshots what the run wrote but leaves the installed skill out', async () => {
      // ARRANGE
      const { root, second } = repoWithTwoRefs();
      const workspace = await createWorkspace({
        repoRoot: root,
        skill: 'refine',
        ref: second,
        skillDir: '.claude/skills',
      });
      mkdirSync(path.join(workspace.root, '.scratch/refine/x'), { recursive: true });
      writeFileSync(path.join(workspace.root, '.scratch/refine/x/calibration.md'), 'asked\n');

      // ACT
      const files = await workspace.snapshot();
      await workspace.remove();

      // ASSERT
      expect(files).toEqual({ '.scratch/refine/x/calibration.md': 'asked\n' });
    });
  });

  describe('failure cases', () => {
    it('throws for a ref the repository does not have and leaves no workspace behind', async () => {
      // ARRANGE
      const { root } = repoWithTwoRefs();
      const parent = mkdtempSync(path.join(scratch, 'parent-'));

      // ACT
      const attempt = createWorkspace({
        repoRoot: root,
        skill: 'refine',
        ref: 'no-such-ref',
        skillDir: '.claude/skills',
        parent,
      });

      // ASSERT
      await expect(attempt).rejects.toThrow(/no-such-ref/);
      expect(readdirSync(parent)).toEqual([]);
    });
  });

  describe('edge cases', () => {
    it('gives two workspaces different folders', async () => {
      // ARRANGE
      const { root, second } = repoWithTwoRefs();
      const options = { repoRoot: root, skill: 'refine', ref: second, skillDir: '.claude/skills' };

      // ACT
      const [a, b] = await Promise.all([createWorkspace(options), createWorkspace(options)]);
      await Promise.all([a.remove(), b.remove()]);

      // ASSERT
      expect(a.root).not.toBe(b.root);
    });
  });
});
