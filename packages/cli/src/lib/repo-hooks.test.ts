import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { verifySettingsAt } from './verify-settings-at.testing.ts';

const repository = resolve(process.cwd(), '..', '..');
const ports = nodePorts();
let scratch: AbsolutePath;

async function run(command: string, args: string[]): Promise<string> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc.run({ command, args, cwd: scratch, environment, output: 'capture' });
  return result.stdout.trim();
}

function prepareScript(): string {
  const manifest = JSON.parse(readFileSync(join(repository, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  return manifest.scripts?.prepare ?? '';
}

async function hooksFolderAfterPrepare(): Promise<string> {
  await run('git', ['init', '--quiet']);
  await run('sh', ['-c', prepareScript()]);
  return run('git', ['config', '--get', 'core.hooksPath']);
}

const hook = (folder: string, name: string): string => readFileSync(join(repository, folder, name), 'utf8');

beforeEach(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), 'repo-hooks-'))) as AbsolutePath;
});

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('the prepare script of this repository', () => {
    it('points git at the folder that holds the hooks which run verify', async () => {
      // ARRANGE
      // ACT
      const folder = await hooksFolderAfterPrepare();
      // ASSERT
      expect(folder).toBe('.husky');
      expect(hook(folder, 'pre-commit')).toContain('verify commit --from-hook');
      expect(hook(folder, 'pre-push')).toContain('verify push --from-hook');
    });
  });
});

describe('failure cases', () => {
  describe('the prepare script of this repository', () => {
    it('leaves no hook of verify.gitHooks outside the folder it sets', async () => {
      // ARRANGE
      const { readVerifySettings } = await verifySettingsAt(ports, repository as AbsolutePath);
      const answer = await readVerifySettings?.();
      const hooks = answer?.kind === 'resolved' ? answer.value.verify.requiredHooks : [];
      // ACT
      const folder = await hooksFolderAfterPrepare();
      // ASSERT
      expect(hooks).toEqual(['pre-commit', 'pre-push']);
      expect(hooks.map((name) => hook(folder, name).startsWith('#!/bin/sh'))).toEqual([true, true]);
    });
  });
});

describe('edge cases', () => {
  describe('the prepare script of this repository', () => {
    it('succeeds outside a git repository, as npm install in an unpacked tarball needs', async () => {
      // ARRANGE
      const script = prepareScript();
      // ACT
      const environment = ports.machine.baseEnvironment({ GIT_CEILING_DIRECTORIES: scratch });
      const result = await ports.proc.run({
        command: 'sh',
        args: ['-c', script],
        cwd: scratch,
        environment,
        output: 'capture',
      });
      // ASSERT
      expect(result.code).toBe(0);
    });
  });
});
