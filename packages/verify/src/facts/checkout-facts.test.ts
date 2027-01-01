import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { findViolations } from '../plan/preflight.pure.ts';
import { gitRunner } from '../testing/git-repository.impure.ts';
import { readCheckoutFacts } from './checkout-facts.impure.ts';

const ports = nodePorts();
const run = gitRunner(ports);
let dir: AbsolutePath;

const git = (...args: string[]): Promise<string> => run(dir, ...args);

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-checkout-')) as AbsolutePath;
  await git('init', '--quiet');
  mkdirSync(path.join(dir, 'node_modules'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const violations = async (required: readonly string[] = []) =>
  findViolations(await readCheckoutFacts(ports, { root: dir, checkout: dir }, required));
const ids = async (required: readonly string[] = []): Promise<string[]> =>
  (await violations(required)).map((violation) => violation.id);

const HOOKS = ['pre-commit', 'pre-push'];

function writeHooks(folder: string, names: readonly string[]): void {
  mkdirSync(path.join(dir, folder), { recursive: true });
  for (const name of names) writeFileSync(path.join(dir, folder, name), '#!/bin/sh\n');
}

describe('success cases', () => {
  describe('readCheckoutFacts', () => {
    it('passes when husky points git at its hooks folder', async () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky', '_'), { recursive: true });
      await git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });
  });

  describe('readCheckoutFacts with required hooks', () => {
    it('passes when git runs a hooks folder that holds every required hook', async () => {
      // ARRANGE
      writeHooks('.husky', HOOKS);
      await git('config', 'core.hooksPath', '.husky');
      // ACT
      const actual = await ids(HOOKS);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('passes a husky layout when the hook sits beside the generated _ folder', async () => {
      // ARRANGE
      writeHooks('.husky', HOOKS);
      mkdirSync(path.join(dir, '.husky', '_'));
      await git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const actual = await ids(HOOKS);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('readCheckoutFacts', () => {
    it('names hooks-not-installed for a project whose devDependencies hold husky, though git has no hooks folder', async () => {
      // ARRANGE
      writeFileSync(path.join(dir, 'package.json'), '{"devDependencies":{"husky":"^9.0.0"}}\n');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['hooks-not-installed']);
    });

    it('names the missing repository and nothing else in a folder git does not govern', async () => {
      // ARRANGE
      rmSync(path.join(dir, '.git'), { recursive: true });
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['not-a-repository']);
    });
  });

  describe('readCheckoutFacts with required hooks', () => {
    it('fails a required hook that is missing from the hooks folder', async () => {
      // ARRANGE
      writeHooks('.husky', ['pre-commit']);
      await git('config', 'core.hooksPath', '.husky');
      // ACT
      const found = (await violations(HOOKS)).map((violation) => [violation.id, violation.problem]);
      // ASSERT
      expect(found).toEqual([['hook-missing', expect.stringContaining('pre-push')]]);
    });

    it('fails a husky layout whose generated stub exists but whose hook file is gone', async () => {
      // ARRANGE
      writeHooks('.husky', ['pre-commit']);
      writeHooks('.husky/_', HOOKS);
      await git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const actual = await ids(HOOKS);
      // ASSERT
      expect(actual).toEqual(['hook-missing']);
    });

    it('fails when git does not run the hooks folder, whatever the folder holds', async () => {
      // ARRANGE
      writeHooks('.husky', HOOKS);
      // ACT
      const actual = await ids(HOOKS);
      // ASSERT
      expect(actual).toEqual(['hooks-not-installed']);
    });
  });

  describe('readCheckoutFacts', () => {
    it('fails a symlinked node_modules', async () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      mkdirSync(path.join(dir, 'elsewhere'));
      symlinkSync(path.join(dir, 'elsewhere'), path.join(dir, 'node_modules'), 'junction');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-symlink']);
    });

    it('fails node_modules installed from another package-lock.json', async () => {
      // ARRANGE
      const vitest = { version: '5.1.2', resolved: 'https://registry.npmjs.org/vitest/-/vitest-5.1.2.tgz' };
      writeFileSync(
        path.join(dir, 'package-lock.json'),
        JSON.stringify({ packages: { 'node_modules/vitest': vitest } }),
      );
      writeFileSync(
        path.join(dir, 'node_modules', '.package-lock.json'),
        JSON.stringify({ packages: { 'node_modules/vitest': { ...vitest, version: '5.1.1' } } }),
      );
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-stale']);
    });

    it('fails a missing node_modules', async () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-missing']);
    });

    it('fails when the project uses husky and git does not run its hooks', async () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky'));
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['hooks-not-installed']);
    });

    it('fails core.bare=true', async () => {
      // ARRANGE
      await git('config', 'core.bare', 'true');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toContain('core-bare');
    });

    it('fails core.symlinks=false', async () => {
      // ARRANGE
      await git('config', 'core.symlinks', 'false');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['core-symlinks-disabled']);
    });

    it('fails .claude/rules entries that are plain files, and accepts real links', async () => {
      // ARRANGE
      const rules = path.join(dir, '.claude', 'rules');
      mkdirSync(rules, { recursive: true });
      writeFileSync(path.join(dir, 'adr.md'), '# adr\n');
      symlinkSync(path.join(dir, 'adr.md'), path.join(rules, 'linked.md'));
      const linkedOnly = await ids();
      writeFileSync(path.join(rules, 'copied.md'), '# copy\n');
      // ACT
      const found = (await violations()).find((violation) => violation.id === 'claude-rules-not-links');
      // ASSERT
      expect(linkedOnly).toEqual([]);
      expect(found?.problem).toContain('copied.md');
      expect(found?.problem).not.toContain('linked.md');
    });
  });
});

describe('edge cases', () => {
  describe('readCheckoutFacts', () => {
    it('reads a package.json that is not JSON as declaring no husky', async () => {
      // ARRANGE
      writeFileSync(path.join(dir, 'package.json'), '{"devDependencies":');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('reads node_modules installed from the current package-lock.json as healthy', async () => {
      // ARRANGE
      const lock = JSON.stringify({ packages: { '': { name: 'fx' }, 'node_modules/a': { version: '1.0.0' } } });
      writeFileSync(path.join(dir, 'package-lock.json'), lock);
      writeFileSync(
        path.join(dir, 'node_modules', '.package-lock.json'),
        JSON.stringify({ packages: { 'node_modules/a': { version: '1.0.0' } } }),
      );
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('reads a healthy checkout without husky as healthy', async () => {
      // ARRANGE
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
