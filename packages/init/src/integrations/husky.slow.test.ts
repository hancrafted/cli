import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Answers } from '../plan/plan.types.ts';
import { recordingPorts, runHarness } from '../testing.ts';

const SOURCE_ROOT = sourceTreeRoot();
const assets = treeAssets(SOURCE_ROOT);
const NODE_FOLDER = dirname(process.execPath);
const IDENTITY = ['-c', 'user.name=husky-test', '-c', 'user.email=husky-test@example.com'];
const TYPE_ERROR = "export const broken: number = 'not a number';\n";
const WITH_VERIFY: Answers = { integrations: ['husky', 'verify'], husky: { hooks: ['pre-push'] } };
const TSCONFIG = { compilerOptions: { strict: true, noEmit: true, module: 'nodenext', target: 'esnext' } };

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
    HANCRAFTED_STATE_DIRECTORY: join(root, 'state'),
  };
  const run = spawnSync('git', [...IDENTITY, ...args], { cwd: repo, env: environment, encoding: 'utf8' });
  return { code: run.status, output: `${run.stdout}${run.stderr}` };
}

function write(file: string, text: string): void {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
}

function realHancrafted(): void {
  const entry = join(SOURCE_ROOT, 'packages', 'cli', 'src', 'main.ts');
  writeFileSync(join(tools, 'hancrafted'), `#!/bin/sh\nexec "${process.execPath}" "${entry}" "$@"\n`);
  chmodSync(join(tools, 'hancrafted'), 0o755);
}

function typescriptOnly(): void {
  mkdirSync(join(repo, 'node_modules', '.bin'), { recursive: true });
  symlinkSync(join(SOURCE_ROOT, 'node_modules', 'typescript'), join(repo, 'node_modules', 'typescript'));
  symlinkSync('../typescript/bin/tsc', join(repo, 'node_modules', '.bin', 'tsc'));
}

function commitWithoutHooks(file: string, text: string): string {
  write(file, text);
  git('add', file);
  const tree = git('write-tree').output.trim();
  const commit = git('commit-tree', tree, '-p', 'HEAD', '-m', `add ${file}`).output.trim();
  git('reset', '--quiet', '--hard', 'HEAD');
  rmSync(join(repo, file), { force: true });
  return commit;
}

const push = (commit: string, branch: string): Run =>
  git('push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`);

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-verify-'))) as AbsolutePath;
  repo = join(root, 'repo') as AbsolutePath;
  tools = join(root, 'tools');
  mkdirSync(repo);
  mkdirSync(tools);
  realHancrafted();
  git('init', '--quiet', '--initial-branch=main');
  git('init', '--quiet', '--bare', '--initial-branch=main', join(root, 'remote.git'));
  git('remote', 'add', 'origin', join(root, 'remote.git'));
  typescriptOnly();
  write('.gitignore', 'node_modules/\nearlier-check-passes\n');
  write('tsconfig.json', `${JSON.stringify(TSCONFIG)}\n`);
  write('code.ts', 'export const fine: number = 1;\n');
  write('earlier-check-passes', '');
  write('.husky/pre-push', '#!/bin/sh\ntest -e earlier-check-passes\n');
  const calls: ProcessRequest[] = [];
  await runHarness(recordingPorts(nodePorts(assets), calls), WITH_VERIFY, { cwd: repo });
  git('add', '-A');
  git('commit', '--quiet', '-m', 'first');
  git('config', 'core.hooksPath', '.husky');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('the shipped pre-push hook with verify', () => {
    it('pushes a clean commit beside an untracked file holding a type error', () => {
      // ARRANGE
      write('untracked.ts', TYPE_ERROR);
      // ACT
      const pushed = push('HEAD', 'main');
      // ASSERT
      expect(pushed.code).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('the shipped pre-push hook with verify', () => {
    it('refuses a pushed commit holding a type error', () => {
      // ARRANGE
      const broken = commitWithoutHooks('broken.ts', TYPE_ERROR);
      // ACT
      const pushed = push(broken, 'broken');
      // ASSERT
      expect(pushed.code).not.toBe(0);
      expect(pushed.output).toContain('typecheck');
    });

    it('refuses a clean push when the line before the block fails', () => {
      // ARRANGE
      rmSync(join(repo, 'earlier-check-passes'));
      // ACT
      const pushed = push('HEAD', 'main');
      // ASSERT
      expect(pushed.code).not.toBe(0);
    });
  });
});
