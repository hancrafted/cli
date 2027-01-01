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

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ports = nodePorts();
const ENTRY = join(process.cwd(), 'src', 'main.ts');
const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];
const HOOK_PATH = `${dirname(process.execPath)}:/usr/bin:/bin`;
let root: AbsolutePath;
let repo: AbsolutePath;
let state: string;
let log: string;

interface Run {
  code: number | null;
  output: string;
}

async function git(...args: string[]): Promise<Run> {
  const environment = ports.machine.baseEnvironment();
  const run = await ports.proc.run({
    command: 'git',
    args: [...IDENTITY, ...args],
    cwd: repo,
    environment,
    output: 'capture',
  });
  return { code: run.code, output: run.stdout + run.stderr };
}

function write(file: string, text: string): void {
  writeFileSync(join(repo, file), text);
}

function hook(name: string, call: string): void {
  const file = join(repo, '.hooks', name);
  const script = `#!/bin/sh\nexport PATH="${HOOK_PATH}" HANCRAFTED_STATE_DIRECTORY="${state}"\nexec "${process.execPath}" "${ENTRY}" ${call}\n`;
  writeFileSync(file, script);
  chmodSync(file, 0o755);
}

function huskyNine(name: string, call: string): void {
  mkdirSync(join(repo, '.husky', '_'), { recursive: true });
  write(
    `.husky/${name}`,
    `export PATH="${HOOK_PATH}" HANCRAFTED_STATE_DIRECTORY="${state}"\n"${process.execPath}" "${ENTRY}" ${call}\n`,
  );
  write('.husky/_/.gitignore', '*');
  write(
    '.husky/_/h',
    'n=$(basename "$0")\ns=$(dirname "$(dirname "$0")")/$n\n[ ! -f "$s" ] && exit 0\nsh -e "$s" "$@"\n',
  );
  write(`.husky/_/${name}`, '#!/usr/bin/env sh\n. "$(dirname "$0")/h"');
  chmodSync(join(repo, '.husky', '_', name), 0o755);
}

function fixingLintStaged(): void {
  const fixer = join(repo, 'node_modules', '.bin', 'lint-staged');
  mkdirSync(dirname(fixer));
  writeFileSync(fixer, '#!/bin/sh\necho "export const fixed = true;" >> code.ts && git add code.ts\n');
  chmodSync(fixer, 0o755);
  write('.lintstagedrc.json', '{ "*.ts": "true" }\n');
  const steps = [{ name: 'fixed', command: 'grep', args: ['-q', 'fixed', 'code.ts'], plans: ['commit'], phase: 2 }];
  write('harness.config.json', `${JSON.stringify({ extraVerifySteps: steps })}\n`);
}

const ranIn = (): string[] => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
const committed = async (file: string): Promise<string> => (await git('show', `HEAD:${file}`)).output;

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'snapshot-hooks-'))) as AbsolutePath;
  repo = join(root, 'repo') as AbsolutePath;
  state = join(root, 'state');
  log = join(root, 'ran-in.log');
  mkdirSync(join(repo, 'node_modules', 'dep'), { recursive: true });
  mkdirSync(join(repo, '.hooks'));
  await git('init', '--quiet', '--initial-branch=main');
  await git('init', '--quiet', '--bare', '--initial-branch=main', join(root, 'remote.git'));
  await git('remote', 'add', 'origin', join(root, 'remote.git'));
  write('node_modules/dep/index.js', 'export {};\n');
  write('.gitignore', 'node_modules/\n.hooks/\n');
  write('package.json', '{}\n');
  write('code.ts', 'export const a = 1;\n');
  const guard = { name: 'guard', command: 'sh', args: ['-c', `pwd -P >> ${log}; test ! -e broken.txt`] };
  const steps = [
    { ...guard, plans: ['commit'], phase: 2 },
    { ...guard, plans: ['push'], phase: 1 },
  ];
  write('harness.config.json', `${JSON.stringify({ extraVerifySteps: steps })}\n`);
  await git('add', '.');
  await git('commit', '--quiet', '--no-verify', '-m', 'first');
  hook('pre-commit', 'verify commit --from-hook');
  hook('pre-push', 'verify push --from-hook');
  await git('config', 'core.hooksPath', '.hooks');
});

afterEach(async () => {
  await ports.proc.run({
    command: 'chmod',
    args: ['-R', 'u+w', root],
    cwd: root,
    environment: ports.machine.baseEnvironment(),
    output: 'capture',
  });
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('the pre-commit hook', () => {
    it('commits staged good work though an unstaged file in the tree is broken', async () => {
      // ARRANGE
      write('code.ts', 'export const a = 2;\n');
      await git('add', 'code.ts');
      write('broken.txt', 'unstaged\n');
      // ACT
      const commit = await git('commit', '--quiet', '-m', 'second');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(ranIn()).toEqual([expect.stringContaining(join(state, 'verify-worktrees'))]);
      expect(readdirSync(join(state, 'verify-worktrees'))).toEqual([]);
    });

    it('runs lint-staged in the checkout before the snapshot, so the commit and the checks hold its fixes', async () => {
      // ARRANGE
      fixingLintStaged();
      write('code.ts', 'export const a = 2;\n');
      await git('add', '.');
      // ACT
      const commit = await git('commit', '--quiet', '-m', 'second');
      // ASSERT
      expect(commit.code).toBe(0);
      expect(await committed('code.ts')).toContain('export const fixed = true;');
    });
  });

  describe('the pre-commit hook', () => {
    it('commits through husky 9, whose core.hooksPath is the relative, gitignored .husky/_', async () => {
      // ARRANGE
      huskyNine('pre-commit', 'verify commit --from-hook');
      await git('add', '.husky/pre-commit');
      await git('commit', '--quiet', '--no-verify', '-m', 'husky');
      await git('config', 'core.hooksPath', '.husky/_');
      write('code.ts', 'export const a = 2;\n');
      await git('add', 'code.ts');
      // ACT
      const commit = await git('commit', '--quiet', '-m', 'second');
      // ASSERT
      expect(commit.output).not.toContain('hooks-not-installed');
      expect(commit.code).toBe(0);
      expect(ranIn()).toEqual([expect.stringContaining(join(state, 'verify-worktrees'))]);
    });
  });

  describe('the pre-push hook', () => {
    it('pushes a good commit though the tree holds broken uncommitted work', async () => {
      // ARRANGE
      write('broken.txt', 'uncommitted\n');
      // ACT
      const push = await git('push', '--quiet', 'origin', 'main');
      // ASSERT
      expect(push.code).toBe(0);
      expect(ranIn()).toEqual([expect.stringContaining(join(state, 'verify-worktrees'))]);
    });
  });
});

describe('failure cases', () => {
  describe('the pre-commit hook', () => {
    it('refuses a broken staged file though the tree no longer holds it', async () => {
      // ARRANGE
      write('broken.txt', 'staged\n');
      await git('add', 'broken.txt');
      rmSync(join(repo, 'broken.txt'));
      // ACT
      const commit = await git('commit', '--quiet', '-m', 'second');
      // ASSERT
      expect(commit.code).not.toBe(0);
      expect((await git('rev-list', '--count', 'HEAD')).output.trim()).toBe('1');
    });
  });

  describe('the pre-push hook', () => {
    it('refuses a broken commit though the clean checkout sits at it', async () => {
      // ARRANGE
      write('broken.txt', 'committed\n');
      await git('add', 'broken.txt');
      await git('commit', '--quiet', '--no-verify', '-m', 'broken');
      // ACT
      const push = await git('push', '--quiet', 'origin', 'main');
      // ASSERT
      expect(push.code).not.toBe(0);
      expect((await git('ls-remote', '--heads', 'origin')).output).toBe('');
    });
  });
});

describe('edge cases', () => {
  describe('the pre-commit hook', () => {
    it.each([
      ['git commit -a', ['-a']],
      ['git commit <path>', ['--', 'code.ts']],
    ])('runs lint-staged on the index %s builds, so its fixes land in the commit', async (_label, form) => {
      // ARRANGE
      fixingLintStaged();
      await git('add', 'harness.config.json');
      await git('commit', '--quiet', '--no-verify', '-m', 'lint-staged');
      write('code.ts', 'export const a = 2;\n');
      // ACT
      const commit = await git('commit', '--quiet', '-m', 'second', ...form);
      // ASSERT
      expect(commit.code).toBe(0);
      expect(await committed('code.ts')).toContain('export const fixed = true;');
    });

    it('verifies the index git commit -a builds, not the one on disk', async () => {
      // ARRANGE
      write('broken.txt', 'tracked\n');
      await git('add', 'broken.txt');
      await git('commit', '--quiet', '--no-verify', '-m', 'broken');
      rmSync(join(repo, 'broken.txt'));
      // ACT
      const commit = await git('commit', '--quiet', '-a', '-m', 'fix');
      // ASSERT
      expect(commit.code).toBe(0);
      expect((await git('ls-files', 'broken.txt')).output).toBe('');
    });
  });

  describe('the pre-commit hook', () => {
    it('warns and still commits when a step leaves a worktree it cannot remove, and so does the next commit', async () => {
      // ARRANGE
      const locked = 'mkdir -p locked/inner && touch locked/inner/file && chmod 500 locked/inner';
      const steps = [{ name: 'lock', command: 'sh', args: ['-c', locked], plans: ['commit'], phase: 2 }];
      write('harness.config.json', `${JSON.stringify({ extraVerifySteps: steps })}\n`);
      await git('add', 'harness.config.json');
      await git('commit', '--quiet', '--no-verify', '-m', 'lock');
      write('code.ts', 'export const a = 2;\n');
      await git('add', 'code.ts');
      const first = await git('commit', '--quiet', '-m', 'second');
      write('code.ts', 'export const a = 3;\n');
      await git('add', 'code.ts');
      // ACT
      const second = await git('commit', '--quiet', '-m', 'third');
      // ASSERT
      expect([first.code, second.code]).toEqual([0, 0]);
      expect(first.output).toContain('could not remove');
      expect(second.output).toContain('could not remove');
    });
  });

  describe('the pre-push hook', () => {
    it('pushes an annotated tag of a good commit after verifying that commit', async () => {
      // ARRANGE
      await git('tag', '-a', 'v1', '-m', 'v1');
      // ACT
      const push = await git('push', '--quiet', 'origin', 'v1');
      // ASSERT
      expect(push.code).toBe(0);
      expect(ranIn()).toHaveLength(1);
    });
  });
});
