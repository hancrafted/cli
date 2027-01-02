import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CONFIG_FILE } from '@hancrafted/config';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ports = nodePorts();
const ENTRY = join(process.cwd(), 'src', 'main.ts');
const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];
let root: AbsolutePath;

async function git(...args: string[]): Promise<number | null> {
  const environment = ports.machine.baseEnvironment();
  const run = await ports.proc.run({
    command: 'git',
    args: [...IDENTITY, ...args],
    cwd: root,
    environment,
    output: 'capture',
  });
  return run.code;
}

function write(file: string, text: string): void {
  writeFileSync(join(root, file), text);
}

const planTheHookSaw = (): string => readFileSync(join(root, 'hook.log'), 'utf8');

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'commit-hook-'))) as AbsolutePath;
  await git('init', '--quiet', '--initial-branch=main');
  write('package.json', '{}\n');
  write('code.ts', 'export const a = 1;\n');
  write('README.md', '# r\n');
  write(CONFIG_FILE, 'project: { documentFiles: ["*.md"] }\n');
  write('.gitignore', 'hook.log\n.hooks/\n');
  await git('add', '.');
  await git('commit', '--quiet', '-m', 'first');
  mkdirSync(join(root, '.hooks'));
  const hook = join(root, '.hooks', 'pre-commit');
  writeFileSync(hook, `#!/bin/sh\n"${process.execPath}" "${ENTRY}" verify commit --dry-run > hook.log 2>&1\nexit 1\n`);
  chmodSync(hook, 0o755);
  await git('config', 'core.hooksPath', '.hooks');
  write('README.md', '# r2\n');
  await git('add', 'README.md');
  write('code.ts', 'export const a = 2;\n');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify commit in a real pre-commit hook', () => {
    it('plans the code lane for git commit -a, which stages a code change in its own index', async () => {
      // ARRANGE
      // ACT
      await git('commit', '--quiet', '-a', '-m', 'second');
      // ASSERT
      expect(planTheHookSaw()).toContain('typecheck');
      expect(planTheHookSaw()).not.toContain('docs-only');
    });
  });
});

describe('failure cases', () => {
  describe('verify commit in a real pre-commit hook', () => {
    it('plans the code lane for git commit <path>, which commits a code file the index does not hold', async () => {
      // ARRANGE
      await git('reset', '--quiet', 'README.md');
      await git('add', 'README.md');
      // ACT
      await git('commit', '--quiet', '-m', 'second', '--', 'code.ts');
      // ASSERT
      expect(planTheHookSaw()).toContain('typecheck');
      expect(planTheHookSaw()).not.toContain('docs-only');
    });
  });
});

describe('edge cases', () => {
  describe('verify commit in a real pre-commit hook', () => {
    it('plans the docs lane only for a plain commit of the staged docs change', async () => {
      // ARRANGE
      // ACT
      await git('commit', '--quiet', '-m', 'second');
      // ASSERT
      expect(planTheHookSaw()).toContain('docs-only change');
    });
  });
});
