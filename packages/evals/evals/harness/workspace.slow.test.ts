import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { hostPorts } from './testing/host-ports.ts';
import { createWorkspace } from './workspace.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'workspace-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const ports = hostPorts({ PATH: '/usr/bin:/bin', HOME: scratch });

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

function fixtureDir(): AbsolutePath {
  const dir = mkdtempSync(path.join(scratch, 'fixture-')) as AbsolutePath;
  mkdirSync(path.join(dir, 'docs/agents/skill-home/refine/local'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/agents/skill-home/refine/local/calibration.md'), 'profile\n');
  return dir;
}

describe('success cases', () => {
  it('installs the skill as it was at the given ref, not as it is now', async () => {
    // ARRANGE
    const { root, first } = repoWithTwoRefs();

    // ACT
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: first,
      skillDir: '.claude/skills',
    });
    const installed = readFileSync(path.join(workspace.root, '.claude/skills/refine/SKILL.md'), 'utf8');
    workspace.remove();

    // ASSERT
    expect(installed).toBe('version one\n');
  });

  it('copies the fixture over the workspace root', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const fixture = fixtureDir();

    // ACT
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
      fixture,
    });
    const profile = readFileSync(
      path.join(workspace.root, 'docs/agents/skill-home/refine/local/calibration.md'),
      'utf8',
    );
    workspace.remove();

    // ASSERT
    expect(profile).toBe('profile\n');
  });

  it('removes the whole workspace', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    });

    // ACT
    workspace.remove();

    // ASSERT
    expect(existsSync(workspace.root)).toBe(false);
  });

  it('snapshots what the run wrote but leaves the installed skill out', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    });
    mkdirSync(path.join(workspace.root, '.scratch/refine/x'), { recursive: true });
    writeFileSync(path.join(workspace.root, '.scratch/refine/x/calibration.md'), 'asked\n');

    // ACT
    const files = workspace.snapshot();
    workspace.remove();

    // ASSERT
    expect(files).toEqual({ '.scratch/refine/x/calibration.md': 'asked\n' });
  });

  it('installs the skill first and then copies the fixture next to it', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const fixture = fixtureDir();
    mkdirSync(path.join(fixture, '.claude'), { recursive: true });
    writeFileSync(path.join(fixture, '.claude/settings.json'), '{}\n');

    // ACT
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
      fixture,
    });
    const skill = readFileSync(path.join(workspace.root, '.claude/skills/refine/SKILL.md'), 'utf8');
    const settings = existsSync(path.join(workspace.root, '.claude/settings.json'));
    workspace.remove();

    // ASSERT
    expect([skill, settings]).toEqual(['version two\n', true]);
  });
});

describe('failure cases', () => {
  it('leaves no folder behind when a linked worktree cannot get the skill', async () => {
    // ARRANGE
    const { root } = repoWithTwoRefs();
    const parent = mkdtempSync(path.join(scratch, 'parent-')) as AbsolutePath;

    // ACT
    const attempt = createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: 'no-such-ref',
      skillDir: '.claude/skills',
      checkout: 'linked-worktree',
      parent,
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(/no-such-ref/);
    expect(readdirSync(parent)).toEqual([]);
  });

  it('throws for a ref the repository does not have and leaves no workspace behind', async () => {
    // ARRANGE
    const { root } = repoWithTwoRefs();
    const parent = mkdtempSync(path.join(scratch, 'parent-')) as AbsolutePath;

    // ACT
    const attempt = createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: 'no-such-ref',
      skillDir: '.claude/skills',
      parent,
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(/no-such-ref/);
    expect(readdirSync(parent)).toEqual([]);
  });

  it('rejects a fixture that carries files under the skill folder, naming the folder', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const fixture = fixtureDir();
    mkdirSync(path.join(fixture, '.claude/skills/refine'), { recursive: true });
    writeFileSync(path.join(fixture, '.claude/skills/refine/SKILL.md'), 'stale copy\n');

    // ACT
    const attempt = createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
      fixture,
      parent: scratch as AbsolutePath,
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(/\.claude\/skills\/refine/);
  });
});

describe('edge cases', () => {
  it('starts in a linked worktree and leaves the ignored files of the fixture in the main checkout', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const parent = mkdtempSync(path.join(scratch, 'parent-')) as AbsolutePath;
    const fixture = fixtureDir();
    const profile = 'docs/agents/skill-home/refine/local/calibration.md';
    writeFileSync(path.join(fixture, '.gitignore'), 'local/\n');
    writeFileSync(path.join(fixture, 'NOTE.md'), 'committed\n');

    // ACT
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
      checkout: 'linked-worktree',
      fixture,
      parent,
    });
    const [main = ''] = git(workspace.root, 'worktree', 'list', '--porcelain').split('\n');
    const mainCheckout = main.replace('worktree ', '');
    const seen = {
      note: existsSync(path.join(workspace.root, 'NOTE.md')),
      skill: readFileSync(path.join(workspace.root, '.claude/skills/refine/SKILL.md'), 'utf8'),
      profileHere: existsSync(path.join(workspace.root, profile)),
      profileInMain: existsSync(path.join(mainCheckout, profile)),
      snapshot: Object.keys(workspace.snapshot()).sort(),
    };
    workspace.remove();

    // ASSERT
    expect(mainCheckout).not.toBe(workspace.root);
    expect(seen).toEqual({
      note: true,
      skill: 'version two\n',
      profileHere: false,
      profileInMain: true,
      snapshot: ['.gitignore', 'NOTE.md'],
    });
    expect(readdirSync(parent)).toEqual([]);
  });

  it('lists the refs the run created in the workspace repository', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const workspace = await createWorkspace(ports, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    });
    const before = await workspace.refs();
    git(workspace.root, 'commit', '-q', '--allow-empty', '-m', 'x');
    git(workspace.root, 'branch', 'feat/other', 'HEAD');
    const commit = git(workspace.root, 'rev-parse', 'HEAD');

    // ACT
    const after = await workspace.refs();
    workspace.remove();

    // ASSERT
    expect(before).toEqual({});
    expect(after).toMatchObject({ 'refs/heads/feat/other': commit });
  });

  it('gives two workspaces different folders', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const options = {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    };

    // ACT
    const a = await createWorkspace(ports, options);
    const b = await createWorkspace(ports, options);
    a.remove();
    b.remove();

    // ASSERT
    expect(a.root).not.toBe(b.root);
  });

  it('names the root by its real path, as the agent sees its working folder', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const options = {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    };

    // ACT
    const workspace = await createWorkspace(ports, options);
    const real = realpathSync(workspace.root);
    workspace.remove();

    // ASSERT
    expect(workspace.root).toBe(real);
  });

  it('leaves another repository alone when GIT_DIR points at it', async () => {
    // ARRANGE
    const { root, second } = repoWithTwoRefs();
    const other = mkdtempSync(path.join(scratch, 'other-'));
    git(other, 'init', '-q');
    const before = git(other, 'config', 'core.bare');
    const hostile = hostPorts({ PATH: '/usr/bin:/bin', HOME: scratch, GIT_DIR: path.join(other, '.git') });

    // ACT
    const workspace = await createWorkspace(hostile, {
      repo: root as AbsolutePath,
      skill: 'refine',
      ref: second,
      skillDir: '.claude/skills',
    });
    workspace.remove();

    // ASSERT
    expect(git(other, 'config', 'core.bare')).toBe(before);
    expect(existsSync(path.join(other, '.git/HEAD'))).toBe(true);
  });
});
