import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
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
import { recordingPorts, runHarness } from '../testing.ts';
import { hookOptions } from './husky.pure.ts';

const assets = treeAssets(sourceTreeRoot());
const NODE_FOLDER = dirname(process.execPath);
const IDENTITY = ['-c', 'user.name=husky-test', '-c', 'user.email=husky-test@example.com'];
const WITH_VERIFY = (hooks: HuskyHook[]): Answers => ({ integrations: ['husky', 'verify'], husky: { hooks } });
const WITHOUT_VERIFY = (hooks: HuskyHook[]): Answers => ({ integrations: ['husky'], husky: { hooks } });
const LINT_STAGED_WITHOUT_VERIFY = (hooks: HuskyHook[]): Answers => ({
  integrations: ['husky', 'oxlint'],
  husky: { hooks },
});
const EARLIER_LINE = 'test -e earlier-check-passes\n';
const PASSING_USER_LINE = 'true\n';
const SETUP_IDIOMS = [
  '[ -n "$CI" ] && exit 0\n',
  'export NVM_DIR="$HOME/.nvm"\n[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"\n',
];
const CHECK_EXIT_CODE = 7;
const FROZEN_INIT = join(sourceTreeRoot(), 'packages/init/fixtures/inits/current-06820cd6.json');
const HUSKY_RUNNER_FILES = Object.entries(
  (JSON.parse(readFileSync(FROZEN_INIT, 'utf8')) as { files: Record<string, string> }).files,
).filter(([path]) => path.startsWith('.husky/_/'));

type Runner = 'git with /bin/sh' | "husky's runner with sh -e";
const RUNNERS: Runner[] = ['git with /bin/sh', "husky's runner with sh -e"];

let root: AbsolutePath;
let repo: AbsolutePath;
let tools: string;

interface Run {
  code: number | null;
  output: string;
}

function git(...args: string[]): Run {
  const environment = {
    PATH: `${tools}:${NODE_FOLDER}:/usr/bin:/bin`,
    HOME: root,
    npm_config_offline: 'true',
    npm_config_cache: join(root, 'npm-cache'),
  };
  const run = spawnSync('git', [...IDENTITY, ...args], { cwd: repo, env: environment, encoding: 'utf8' });
  return { code: run.status, output: `${run.stdout}${run.stderr}` };
}

function write(file: string, text: string): void {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
}

function tool(folder: string, name: string, script: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(folder, name), 0o755);
}

const fakeHancrafted = (): void =>
  tool(
    tools,
    'hancrafted',
    `cat > /dev/null; [ -e "$PWD/checks-exit" ] && exit ${CHECK_EXIT_CODE}; test ! -e "$PWD/checks-fail"`,
  );

const installed = (name: string): void => tool(join(repo, 'node_modules', '.bin'), name, 'test ! -e "$PWD/broken.ts"');

async function init(answers: Answers): Promise<void> {
  const calls: ProcessRequest[] = [];
  await runHarness(recordingPorts(nodePorts(assets), calls), answers, { cwd: repo });
}

const hookText = (hook: HuskyHook): string => readFileSync(join(repo, '.husky', hook), 'utf8');

function commitAll(message: string): Run {
  git('add', '-A');
  return git('commit', '--quiet', '-m', message);
}

const pushMain = (): Run => git('push', '--quiet', 'origin', 'HEAD:refs/heads/main');

function useHooks(runner: Runner): void {
  if (runner === 'git with /bin/sh') {
    git('config', 'core.hooksPath', '.husky');
    return;
  }
  for (const [path, text] of HUSKY_RUNNER_FILES) {
    write(path, text);
    chmodSync(join(repo, path), 0o755);
  }
  git('config', 'core.hooksPath', '.husky/_');
}

function runHook(shell: string[], hook: HuskyHook): Run {
  const environment = { PATH: `${tools}:${NODE_FOLDER}:/usr/bin:/bin`, HOME: root };
  const run = spawnSync(shell[0] ?? 'sh', [...shell.slice(1), join('.husky', hook)], {
    cwd: repo,
    env: environment,
    encoding: 'utf8',
    input: '',
  });
  return { code: run.status, output: `${run.stdout}${run.stderr}` };
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-hooks-'))) as AbsolutePath;
  repo = join(root, 'repo') as AbsolutePath;
  tools = join(root, 'tools');
  mkdirSync(repo);
  mkdirSync(tools);
  git('init', '--quiet', '--initial-branch=main');
  git('init', '--quiet', '--bare', '--initial-branch=main', join(root, 'remote.git'));
  git('remote', 'add', 'origin', join(root, 'remote.git'));
  write('.gitignore', 'node_modules/\nearlier-check-passes\nchecks-fail\n');
  write('earlier-check-passes', '');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe.each(RUNNERS)('the shipped pre-commit hook, run by %s', (runner) => {
    it('commits when the line before the block and the block both pass', async () => {
      // ARRANGE
      fakeHancrafted();
      write('.husky/pre-commit', `#!/bin/sh\n${EARLIER_LINE}`);
      await init(WITH_VERIFY(['pre-commit']));
      useHooks(runner);
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).toBe(0);
    });
  });

  describe("the shipped pre-commit hook, run by husky's runner with sh -e", () => {
    it.each(SETUP_IDIOMS)('commits when the setup line just above the block is %j and returns 1', async (idiom) => {
      // ARRANGE
      fakeHancrafted();
      write('.husky/pre-commit', idiom);
      await init(WITH_VERIFY(['pre-commit']));
      useHooks("husky's runner with sh -e");
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).toBe(0);
    });
  });

  describe('the shipped pre-push hook without verify', () => {
    it('pushes a clean commit beside an untracked file holding a type error', async () => {
      // ARRANGE
      installed('tsc');
      await init(WITHOUT_VERIFY(['pre-push']));
      commitAll('first');
      git('config', 'core.hooksPath', '.husky');
      write('broken.ts', "export const broken: number = 'not a number';\n");
      // ACT
      const push = pushMain();
      // ASSERT
      expect(push.code).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe.each(RUNNERS)('the shipped pre-commit hook, run by %s', (runner) => {
    it('refuses the commit when the line before the block fails and the block passes', async () => {
      // ARRANGE
      fakeHancrafted();
      write('.husky/pre-commit', `#!/bin/sh\n${EARLIER_LINE}`);
      await init(WITH_VERIFY(['pre-commit']));
      useHooks(runner);
      rmSync(join(repo, 'earlier-check-passes'));
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).not.toBe(0);
    });

    it('refuses the commit when the block fails and a user line after it passes', async () => {
      // ARRANGE
      fakeHancrafted();
      await init(WITH_VERIFY(['pre-commit']));
      write('.husky/pre-commit', `#!/bin/sh\n${hookText('pre-commit')}${PASSING_USER_LINE}`);
      useHooks(runner);
      write('checks-fail', '');
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).not.toBe(0);
    });

    it('refuses the commit when lint-staged fails, without verify', async () => {
      // ARRANGE
      installed('lint-staged');
      await init(LINT_STAGED_WITHOUT_VERIFY(['pre-commit']));
      useHooks(runner);
      write('broken.ts', "export const broken: number = 'not a number';\n");
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).not.toBe(0);
    });
  });

  describe.each(RUNNERS)('the shipped pre-push hook, run by %s', (runner) => {
    it('refuses the push when the line before the block fails and the block passes', async () => {
      // ARRANGE
      fakeHancrafted();
      write('.husky/pre-push', `#!/bin/sh\n${EARLIER_LINE}`);
      await init(WITH_VERIFY(['pre-push']));
      commitAll('first');
      useHooks(runner);
      rmSync(join(repo, 'earlier-check-passes'));
      // ACT
      const push = pushMain();
      // ASSERT
      expect(push.code).not.toBe(0);
    });
  });
});

describe('edge cases', () => {
  describe.each(RUNNERS)('a hook whose tool is not installed, run by %s', (runner) => {
    it('commits and names the skipped tool when hancrafted is not on PATH', async () => {
      // ARRANGE
      const skipped = 'hancrafted';
      await init(WITH_VERIFY(['pre-commit']));
      useHooks(runner);
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(commit.output).toContain(skipped);
    });

    it('commits and names the skipped tool when lint-staged is not installed, with no download', async () => {
      // ARRANGE
      const skipped = 'lint-staged';
      await init(LINT_STAGED_WITHOUT_VERIFY(['pre-commit']));
      useHooks(runner);
      // ACT
      const commit = commitAll('first');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(commit.output).toContain(skipped);
    });
  });

  describe('the exit code of a failing check', () => {
    it.each([[['sh']], [['sh', '-e']]])('is the exit code of the hook run by %j', async (shell) => {
      // ARRANGE
      fakeHancrafted();
      await init(WITH_VERIFY(['pre-commit']));
      write('checks-exit', '');
      // ACT
      const hook = runHook(shell, 'pre-commit');
      // ASSERT
      expect(hook.code).toBe(CHECK_EXIT_CODE);
    });
  });

  describe('the pre-push choice without verify', () => {
    it('writes no pre-push check and is offered with a hint that promises none', async () => {
      // ARRANGE
      const noCheck = 'no check';
      // ACT
      await init(WITHOUT_VERIFY(['pre-push']));
      const offered = hookOptions(false).find(({ value }) => value === 'pre-push');
      // ASSERT
      expect(existsSync(join(repo, '.husky/pre-push'))).toBe(false);
      expect(offered?.hint).toContain(noCheck);
    });
  });

  describe('a checkout that converts line endings', () => {
    it('writes the hook files with LF line endings under core.autocrlf', async () => {
      // ARRANGE
      fakeHancrafted();
      await init(WITH_VERIFY(['pre-commit']));
      commitAll('first');
      git('config', 'core.autocrlf', 'true');
      rmSync(join(repo, '.husky/pre-commit'));
      // ACT
      git('checkout', '--', '.husky/pre-commit');
      // ASSERT
      expect(hookText('pre-commit')).not.toContain('\r');
    });
  });
});
