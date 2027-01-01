import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
const FROZEN_INIT = join(sourceTreeRoot(), 'packages/init/fixtures/inits/current-06820cd6.json');
const HUSKY_RUNNER_FILES = Object.entries(
  (JSON.parse(readFileSync(FROZEN_INIT, 'utf8')) as { files: Record<string, string> }).files,
).filter(([path]) => path.startsWith('.husky/_/'));

const CHECK_SEES_FOLDER = 'echo "$PWD" > "$ROOT_MARKER/ran-in"; test ! -e "$PWD/checks-fail"';

const HUSKY_9_CLI = `
case "$1" in *..*) echo ".. not allowed"; exit 0;; esac
[ -e .git ] || { echo ".git can't be found"; exit 0; }
git config core.hooksPath "$1/_" || exit 1
mkdir -p "$1/_"
cp "$RUNNER_SOURCE"/* "$1/_/"
`;

let root: AbsolutePath;
let repo: AbsolutePath;
let tools: string;

interface Run {
  code: number | null;
  output: string;
}

const environment = (): Record<string, string> => ({
  PATH: `${tools}:${NODE_FOLDER}:/usr/bin:/bin`,
  HOME: root,
  ROOT_MARKER: root,
  RUNNER_SOURCE: join(root, 'runner'),
});

function run(command: string, args: string[], cwd: string): Run {
  const done = spawnSync(command, args, { cwd, env: environment(), encoding: 'utf8', input: '' });
  return { code: done.status, output: `${done.stdout}${done.stderr}` };
}

const git = (cwd: string, ...args: string[]): Run => run('git', [...IDENTITY, ...args], cwd);

function write(file: string, text: string): void {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
}

function tool(name: string, script: string): void {
  writeFileSync(join(tools, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(tools, name), 0o755);
}

function runnerFiles(): void {
  for (const [path, text] of HUSKY_RUNNER_FILES) {
    const file = join(root, 'runner', path.slice('.husky/_/'.length));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    chmodSync(file, 0o755);
  }
}

async function initIn(folder: string, answers: Answers = WITH_VERIFY): Promise<void> {
  const calls: ProcessRequest[] = [];
  const cwd = join(repo, folder) as AbsolutePath;
  mkdirSync(cwd, { recursive: true });
  await runHarness(recordingPorts(nodePorts(assets), calls), answers, {
    cwd,
    facts: { ...GREENFIELD, gitFolder: folder },
  });
}

const prepareOf = (folder: string): string =>
  (JSON.parse(readFileSync(join(repo, folder, 'package.json'), 'utf8')) as { scripts: { prepare: string } }).scripts
    .prepare;

const npmRunPrepare = (folder: string): Run => run('sh', ['-c', prepareOf(folder)], join(repo, folder));

function commitFrom(cwd: string): Run {
  git(cwd, 'add', '-A');
  return git(cwd, 'commit', '--quiet', '-m', 'change');
}

const checkRanIn = (): string => readFileSync(join(root, 'ran-in'), 'utf8').trim();

async function installedIn(folder: string): Promise<void> {
  tool('hancrafted', `cat > /dev/null; ${CHECK_SEES_FOLDER}`);
  tool('husky', HUSKY_9_CLI);
  runnerFiles();
  await initIn(folder);
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', 'adopt');
  expect(npmRunPrepare(folder).code).toBe(0);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-folder-'))) as AbsolutePath;
  repo = join(root, 'repo') as AbsolutePath;
  tools = join(root, 'tools');
  mkdirSync(repo);
  mkdirSync(tools);
  git(repo, 'init', '--quiet', '--initial-branch=main');
  write('.gitignore', 'checks-fail\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('the prepare script husky is given below the root', () => {
    it.each([
      ['app', 'cd .. && husky app/.husky'],
      ['a/b', 'cd ../.. && husky a/b/.husky'],
      ['packages/web/ui', 'cd ../../.. && husky packages/web/ui/.husky'],
    ])('for %s is %s', async (folder, expected) => {
      // ARRANGE
      write(`${folder}/package.json`, '{}\n');
      // ACT
      await initIn(folder);
      // ASSERT
      expect(prepareOf(folder)).toBe(expected);
    });

    it('stays husky at the root of the repository', async () => {
      // ARRANGE
      write('package.json', '{}\n');
      // ACT
      await initIn('');
      // ASSERT
      expect(prepareOf('')).toBe('husky');
    });
  });

  describe('git hooks of a package below the root, after its prepare script ran', () => {
    it.each(['', 'app'])(
      'lets a commit through that is made from %j, running the check in the package',
      async (from) => {
        // ARRANGE
        write('app/package.json', '{}\n');
        await installedIn('app');
        write('app/change.txt', 'changed\n');
        // ACT
        const commit = commitFrom(join(repo, from));
        // ASSERT
        expect(commit.code).toBe(0);
        expect(checkRanIn()).toBe(join(repo, 'app'));
      },
    );

    it('runs the check of a two-level package in that package', async () => {
      // ARRANGE
      write('a/b/package.json', '{}\n');
      await installedIn('a/b');
      write('a/b/change.txt', 'changed\n');
      // ACT
      const commit = commitFrom(repo);
      // ASSERT
      expect(commit.code).toBe(0);
      expect(checkRanIn()).toBe(join(repo, 'a/b'));
    });

    it('runs a second managed block in the package after the first moved into it', async () => {
      // ARRANGE
      write('app/package.json', '{}\n');
      await installedIn('app');
      const hook = join(repo, 'app/.husky/pre-commit');
      const text = readFileSync(hook, 'utf8');
      writeFileSync(hook, `${text}${text.replace('#!/bin/sh\n', '')}`);
      write('app/change.txt', 'changed\n');
      // ACT
      const commit = commitFrom(repo);
      // ASSERT
      expect(commit.code).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('git hooks of a package below the root, after its prepare script ran', () => {
    it.each(['', 'app'])('refuses a commit that is made from %j when the check in the package fails', async (from) => {
      // ARRANGE
      write('app/package.json', '{}\n');
      await installedIn('app');
      write('app/checks-fail', '');
      write('app/change.txt', 'changed\n');
      // ACT
      const commit = commitFrom(join(repo, from));
      // ASSERT
      expect(commit.code).not.toBe(0);
    });
  });
});

describe('edge cases', () => {
  describe('the hook blocks written below the root', () => {
    it.each<HuskyHook>(['pre-commit', 'pre-push'])('start the %s block with a move into the package', async (hook) => {
      // ARRANGE
      write('app/package.json', '{}\n');
      // ACT
      await initIn('app');
      // ASSERT
      const block = readFileSync(join(repo, 'app/.husky', hook), 'utf8');
      expect(block).toContain(`cd "$(git rev-parse --show-toplevel)"/app || exit 1`);
    });

    it('write no move at the root of the repository', async () => {
      // ARRANGE
      write('package.json', '{}\n');
      // ACT
      await initIn('');
      // ASSERT
      expect(readFileSync(join(repo, '.husky/pre-commit'), 'utf8')).not.toContain('cd ');
    });
  });
});
