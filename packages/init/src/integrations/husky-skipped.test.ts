import { spawnSync } from 'node:child_process';
import {
  chmodSync,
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
import { dirname, join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Answers, HuskyHook } from '../plan/plan.types.ts';
import { GREENFIELD, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());
const NODE_FOLDER = dirname(process.execPath);
const IDENTITY = ['-c', 'user.name=husky-test', '-c', 'user.email=husky-test@example.com'];
const WITH_VERIFY: Answers = { integrations: ['husky', 'verify'], husky: { hooks: ['pre-commit', 'pre-push'] } };
const LINT_STAGED_ONLY: Answers = { integrations: ['husky', 'oxlint'], husky: { hooks: ['pre-commit'] } };
const FROZEN_INIT = join(sourceTreeRoot(), 'packages/init/fixtures/inits/current-06820cd6.json');
const HUSKY_RUNNER_FILES = Object.entries(
  (JSON.parse(readFileSync(FROZEN_INIT, 'utf8')) as { files: Record<string, string> }).files,
).filter(([path]) => path.startsWith('.husky/_/'));
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

type Runner = 'git with /bin/sh' | "husky's runner with sh -e";
const RUNNERS: Runner[] = ['git with /bin/sh', "husky's runner with sh -e"];

let root: AbsolutePath;
let repo: AbsolutePath;
let tools: string;

interface Run {
  code: number | null;
  output: string;
}

const pathWith = (): string => `${tools}:${NODE_FOLDER}:/usr/bin:/bin`;
const pathWithout = (): string => `${NODE_FOLDER}:/usr/bin:/bin`;

function git(cwd: string, path: string, ...args: string[]): Run {
  const environment = { PATH: path, HOME: root };
  const run = spawnSync('git', [...IDENTITY, ...args], { cwd, env: environment, encoding: 'utf8' });
  return { code: run.status, output: `${run.stdout}${run.stderr}` };
}

const gitIn = (cwd: string, ...args: string[]): Run => git(cwd, pathWith(), ...args);

function write(file: string, text: string): void {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
}

function tool(folder: string, name: string, script: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(folder, name), 0o755);
}

const presentHancrafted = (): void => tool(tools, 'hancrafted', 'cat > /dev/null; test ! -e "$PWD/checks-fail"');

const presentLintStaged = (): void =>
  tool(join(repo, 'node_modules', '.bin'), 'lint-staged', 'test ! -e "$PWD/checks-fail"');

async function init(answers: Answers, folder = ''): Promise<void> {
  const calls: ProcessRequest[] = [];
  const cwd = join(repo, folder) as AbsolutePath;
  mkdirSync(cwd, { recursive: true });
  await runHarness(recordingPorts(nodePorts(assets), calls), answers, {
    cwd,
    facts: { ...GREENFIELD, gitFolder: folder },
  });
}

function useHooks(runner: Runner, folder = ''): void {
  const hooks = folder === '' ? '.husky' : `${folder}/.husky`;
  if (runner === 'git with /bin/sh') {
    gitIn(repo, 'config', 'core.hooksPath', hooks);
    return;
  }
  for (const [path, text] of HUSKY_RUNNER_FILES) {
    write(`${hooks}/_/${path.slice('.husky/_/'.length)}`, text);
    chmodSync(join(repo, hooks, '_', path.slice('.husky/_/'.length)), 0o755);
  }
  gitIn(repo, 'config', 'core.hooksPath', `${hooks}/_`);
}

function commitFrom(cwd: string, path: string, message = 'change'): Run {
  write(`change-${message}.txt`, `${message}\n`);
  git(cwd, path, 'add', '-A');
  return git(cwd, path, 'commit', '--quiet', '-m', message);
}

const markerPath = (hook: HuskyHook, gitDirectory = join(repo, '.git')): string =>
  join(gitDirectory, 'hancrafted', 'skipped', hook);

const markerLines = (hook: HuskyHook, gitDirectory?: string): Record<string, string> =>
  Object.fromEntries(
    readFileSync(markerPath(hook, gitDirectory), 'utf8')
      .trimEnd()
      .split('\n')
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
  );

const plantMarker = (hook: HuskyHook): void => {
  mkdirSync(dirname(markerPath(hook)), { recursive: true });
  writeFileSync(markerPath(hook), 'hook=x\ntool=hancrafted\ncommand=c\nskipped_at=t\nhead=\n');
};

const headOf = (): string => gitIn(repo, 'rev-parse', 'HEAD').output.trim();

async function installed(answers: Answers, runner: Runner = 'git with /bin/sh', folder = ''): Promise<void> {
  write('.gitignore', 'node_modules/\nchecks-fail\n');
  write('first.txt', 'first\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '--quiet', '-m', 'first');
  await init(answers, folder);
  useHooks(runner, folder);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-skipped-'))) as AbsolutePath;
  repo = join(root, 'repo') as AbsolutePath;
  tools = join(root, 'tools');
  mkdirSync(repo);
  mkdirSync(tools);
  gitIn(repo, 'init', '--quiet', '--initial-branch=main');
  gitIn(root, 'init', '--quiet', '--bare', '--initial-branch=main', join(root, 'remote.git'));
  gitIn(repo, 'remote', 'add', 'origin', join(root, 'remote.git'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe.each(RUNNERS)('a commit with hancrafted off PATH, run by %s', (runner) => {
    it('goes through and leaves the pre-commit marker naming the tool, the command and the commit it skipped from', async () => {
      // ARRANGE
      await installed(WITH_VERIFY, runner);
      const before = headOf();
      // ACT
      const commit = commitFrom(repo, pathWithout());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(markerLines('pre-commit')).toEqual({
        hook: 'pre-commit',
        tool: 'hancrafted',
        command: 'hancrafted verify commit --from-hook',
        skipped_at: expect.stringMatching(TIMESTAMP),
        head: before,
      });
    });
  });

  describe('a push with hancrafted off PATH and no upstream', () => {
    it('goes through and leaves the pre-push marker with no head', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      // ACT
      const push = git(repo, pathWithout(), 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
      // ASSERT
      expect(push.code).toBe(0);
      expect(markerLines('pre-push')).toMatchObject({
        hook: 'pre-push',
        tool: 'hancrafted',
        command: 'hancrafted verify push --from-hook',
        head: '',
      });
      expect(existsSync(markerPath('pre-commit'))).toBe(false);
    });
  });

  describe('a push with hancrafted off PATH on a branch with an upstream', () => {
    it('records the remote tip before the pushed commits, so head..HEAD lists exactly the unchecked ones', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      presentHancrafted();
      git(repo, pathWith(), 'push', '--quiet', '-u', 'origin', 'main');
      const remoteTip = headOf();
      commitFrom(repo, pathWith(), 'one');
      commitFrom(repo, pathWith(), 'two');
      const pushed = gitIn(repo, 'rev-list', '--reverse', `${remoteTip}..HEAD`).output.trim().split('\n');
      // ACT
      const push = git(repo, pathWithout(), 'push', '--quiet');
      // ASSERT
      expect(push.code).toBe(0);
      expect(pushed).toHaveLength(2);
      const { head } = markerLines('pre-push');
      expect(head).toBe(remoteTip);
      expect(gitIn(repo, 'rev-list', '--reverse', `${head}..${headOf()}`).output.trim().split('\n')).toEqual(pushed);
    });
  });

  describe('a commit with lint-staged off node_modules/.bin', () => {
    it('goes through and leaves a marker naming lint-staged', async () => {
      // ARRANGE
      await installed(LINT_STAGED_ONLY);
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(markerLines('pre-commit')).toMatchObject({
        hook: 'pre-commit',
        tool: 'lint-staged',
        command: 'node_modules/.bin/lint-staged',
      });
    });
  });

  describe.each(RUNNERS)('a passing hook run with hancrafted present, run by %s', (runner) => {
    it('removes the pre-commit marker', async () => {
      // ARRANGE
      await installed(WITH_VERIFY, runner);
      presentHancrafted();
      commitFrom(repo, pathWithout(), 'skipped');
      expect(existsSync(markerPath('pre-commit'))).toBe(true);
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(existsSync(markerPath('pre-commit'))).toBe(false);
    });
  });

  describe('a passing pre-push run with hancrafted present', () => {
    it('removes the pre-push marker and keeps the pre-commit one', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      presentHancrafted();
      git(repo, pathWithout(), 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
      plantMarker('pre-commit');
      // ACT
      const push = git(repo, pathWith(), 'push', '--quiet', 'origin', 'HEAD:refs/heads/other');
      // ASSERT
      expect(push.code).toBe(0);
      expect(existsSync(markerPath('pre-push'))).toBe(false);
      expect(existsSync(markerPath('pre-commit'))).toBe(true);
    });
  });

  describe('a passing hook run with lint-staged present', () => {
    it('removes the marker', async () => {
      // ARRANGE
      await installed(LINT_STAGED_ONLY);
      commitFrom(repo, pathWith(), 'skipped');
      presentLintStaged();
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(existsSync(markerPath('pre-commit'))).toBe(false);
    });
  });

  describe('a commit with hancrafted off PATH in a linked worktree', () => {
    it("leaves the marker in that worktree's git directory and none in the main one", async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '--quiet', '-m', 'hooks');
      rmSync(markerPath('pre-commit'));
      const linked = join(root, 'linked');
      gitIn(repo, 'worktree', 'add', '--quiet', '-b', 'side', linked);
      writeFileSync(join(linked, 'change.txt'), 'change\n');
      git(linked, pathWithout(), 'add', '-A');
      // ACT
      const commit = git(linked, pathWithout(), 'commit', '--quiet', '-m', 'side');
      // ASSERT
      expect(commit.code).toBe(0);
      const linkedGitDirectory = join(repo, '.git', 'worktrees', 'linked');
      expect(markerLines('pre-commit', linkedGitDirectory)).toMatchObject({ tool: 'hancrafted' });
      expect(existsSync(markerPath('pre-commit'))).toBe(false);
    });

    it('is cleared by a passing hook run in that worktree only', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      presentHancrafted();
      gitIn(repo, 'add', '-A');
      gitIn(repo, 'commit', '--quiet', '-m', 'hooks');
      const linked = join(root, 'linked');
      gitIn(repo, 'worktree', 'add', '--quiet', '-b', 'side', linked);
      writeFileSync(join(linked, 'one.txt'), 'one\n');
      git(linked, pathWithout(), 'add', '-A');
      git(linked, pathWithout(), 'commit', '--quiet', '-m', 'one');
      commitFrom(repo, pathWithout(), 'main-skipped');
      writeFileSync(join(linked, 'two.txt'), 'two\n');
      git(linked, pathWith(), 'add', '-A');
      // ACT
      const commit = git(linked, pathWith(), 'commit', '--quiet', '-m', 'two');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(existsSync(markerPath('pre-commit', join(repo, '.git', 'worktrees', 'linked')))).toBe(false);
      expect(existsSync(markerPath('pre-commit'))).toBe(true);
    });
  });

  describe('a commit with hancrafted off PATH from a package below the root of the repository', () => {
    it.each(['', 'app'])('made from %j leaves the marker in the git directory, not in the package', async (from) => {
      // ARRANGE
      write('app/package.json', '{}\n');
      await installed(WITH_VERIFY, 'git with /bin/sh', 'app');
      // ACT
      const commit = commitFrom(join(repo, from), pathWithout());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(markerLines('pre-commit')).toMatchObject({ tool: 'hancrafted' });
      expect(existsSync(join(repo, 'app', '.git'))).toBe(false);
      expect(gitIn(repo, 'status', '--porcelain', '--ignored').output).not.toContain('hancrafted/skipped');
    });
  });
});

describe('failure cases', () => {
  describe.each(RUNNERS)('a failing hook run with hancrafted present, run by %s', (runner) => {
    it('refuses the commit and keeps the marker', async () => {
      // ARRANGE
      await installed(WITH_VERIFY, runner);
      presentHancrafted();
      commitFrom(repo, pathWithout(), 'skipped');
      write('checks-fail', '');
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).not.toBe(0);
      expect(existsSync(markerPath('pre-commit'))).toBe(true);
    });
  });

  describe('a failing hook run with lint-staged present', () => {
    it('refuses the commit and keeps the marker', async () => {
      // ARRANGE
      await installed(LINT_STAGED_ONLY);
      commitFrom(repo, pathWith(), 'skipped');
      presentLintStaged();
      write('checks-fail', '');
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).not.toBe(0);
      expect(existsSync(markerPath('pre-commit'))).toBe(true);
    });
  });

  describe('a marker that cannot be written', () => {
    it.each(RUNNERS)(
      'does not fail the commit when %s skips and a folder holds the place of the marker',
      async (runner) => {
        // ARRANGE
        await installed(WITH_VERIFY, runner);
        mkdirSync(markerPath('pre-commit'), { recursive: true });
        // ACT
        const commit = commitFrom(repo, pathWithout());
        // ASSERT
        expect(commit.code).toBe(0);
      },
    );
  });
  describe('a marker that cannot be removed', () => {
    it.each(RUNNERS)(
      'does not fail a passing commit when %s runs and a folder holds the place of the marker',
      async (runner) => {
        // ARRANGE
        await installed(WITH_VERIFY, runner);
        presentHancrafted();
        mkdirSync(markerPath('pre-commit'), { recursive: true });
        // ACT
        const commit = commitFrom(repo, pathWith());
        // ASSERT
        expect(commit.code).toBe(0);
      },
    );

    it.each(RUNNERS)(
      'does not fail a passing push when %s runs and a folder holds the place of the marker',
      async (runner) => {
        // ARRANGE
        await installed(WITH_VERIFY, runner);
        presentHancrafted();
        mkdirSync(markerPath('pre-push'), { recursive: true });
        // ACT
        const push = git(repo, pathWith(), 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
        // ASSERT
        expect(push.code).toBe(0);
      },
    );
  });
});

describe('edge cases', () => {
  describe('two commits with hancrafted off PATH', () => {
    it('keep the first skip, so head names the commit before every unchecked one', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      const before = headOf();
      commitFrom(repo, pathWithout(), 'one');
      // ACT
      const commit = commitFrom(repo, pathWithout(), 'two');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(markerLines('pre-commit').head).toBe(before);
      expect(readdirSync(dirname(markerPath('pre-commit')))).toEqual(['pre-commit']);
    });
  });

  describe('a commit with hancrafted present and no marker', () => {
    it('leaves no marker behind', async () => {
      // ARRANGE
      await installed(WITH_VERIFY);
      presentHancrafted();
      // ACT
      const commit = commitFrom(repo, pathWith());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(existsSync(markerPath('pre-commit'))).toBe(false);
    });
  });

  describe('a commit with hancrafted off PATH in a repository with no commit yet', () => {
    it('leaves a marker whose head is empty', async () => {
      // ARRANGE
      write('.gitignore', 'node_modules/\n');
      await init(WITH_VERIFY);
      useHooks('git with /bin/sh');
      // ACT
      const commit = commitFrom(repo, pathWithout());
      // ASSERT
      expect(commit.code).toBe(0);
      expect(markerLines('pre-commit').head).toBe('');
    });
  });
});
