import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { configText, setupAt } from '../config/project-setup.testing.ts';
import { createInitCommand, createUpdateCommand } from '../index.ts';
import { gitTestEnvironment, SILENT, withPinnedGitConfig } from '../testing.ts';

const REAL = nodePorts(treeAssets(sourceTreeRoot()));

const PACKAGE_JSON = { name: 'adopter', private: true, type: 'module', devDependencies: {} };

const CI_WORKFLOW = '.github/workflows/ci.yml';

const ARCHGATE_CONFIG = '.archgate/config.json';

let root: string;

let repo: string;

let globalConfig: string;

function git(...args: string[]): void {
  const result = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: gitTestEnvironment(process.env),
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

function worktreeChanges(): string {
  const listed = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: repo,
    encoding: 'utf8',
    env: gitTestEnvironment(process.env),
  });
  return listed.stdout;
}

function cloneWithOriginHead(originHead: string | undefined): void {
  git('remote', 'add', 'origin', 'git@github.com:acme/app.git');
  if (originHead !== undefined) git('symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${originHead}`);
}

function declaring(baseBranch: unknown): void {
  const config = configText({ baseBranch, integrations: ['archgate', 'github-ci'], lintRules: [], hooks: [] });
  writeFileSync(join(repo, 'package.json'), `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`);
  writeFileSync(join(repo, 'hancrafted.config.yaml'), config);
  git('add', '-A');
  git('commit', '--quiet', '-m', 'base');
}

async function running(create: typeof createInitCommand, args: string[]): Promise<{ code: Outcome; out: string }> {
  const run = async (request: ProcessRequest) => (request.command === 'git' ? REAL.proc.run(request) : SILENT);
  const ports = withPinnedGitConfig({ ...REAL, proc: { ...REAL.proc, run } }, globalConfig);
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const code = await create(ports, setupAt(ports, repo, '9.9.9')).run(args, io, placeAt(repo as AbsolutePath));
  return { code, out };
}

const adopt = (): Promise<{ code: Outcome; out: string }> => running(createUpdateCommand, ['--adopt', '--force']);

const initYes = (): Promise<{ code: Outcome; out: string }> => running(createInitCommand, ['--yes']);

const shipped = (path: string): string => readFileSync(join(repo, path), 'utf8');

const archgateBaseBranch = (): unknown => (JSON.parse(shipped(ARCHGATE_CONFIG)) as { baseBranch?: unknown }).baseBranch;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'base-branch-')));
  repo = join(root, 'repo');
  globalConfig = join(root, 'gitconfig');
  writeFileSync(globalConfig, '');
  mkdirSync(repo);
  git('init', '--quiet', '-b', 'main');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('update --adopt in a clone whose origin/HEAD names another branch', () => {
    it('ships the baseBranch hancrafted.config.yaml declares to CI and archgate', async () => {
      // ARRANGE
      const declared = 'main';
      cloneWithOriginHead('feature/x');
      declaring(declared);
      // ACT
      const outcome = await adopt();
      // ASSERT
      expect(outcome.code, outcome.out).toBe('succeeded');
      expect(shipped(CI_WORKFLOW)).toContain(`branches: ['${declared}']`);
      expect(archgateBaseBranch()).toBe(`origin/${declared}`);
    });
  });

  describe('update --adopt with no declared baseBranch', () => {
    it('ships the branch origin/HEAD names', async () => {
      // ARRANGE
      const originHead = 'trunk';
      cloneWithOriginHead(originHead);
      declaring(undefined);
      // ACT
      const outcome = await adopt();
      // ASSERT
      expect(outcome.code, outcome.out).toBe('succeeded');
      expect(shipped(CI_WORKFLOW)).toContain(`branches: ['${originHead}']`);
      expect(archgateBaseBranch()).toBe(`origin/${originHead}`);
    });

    it('ships init.defaultBranch when there is no origin', async () => {
      // ARRANGE
      const initDefaultBranch = 'trunk';
      writeFileSync(globalConfig, `[init]\n\tdefaultBranch = ${initDefaultBranch}\n`);
      declaring(undefined);
      // ACT
      const outcome = await adopt();
      // ASSERT
      expect(outcome.code, outcome.out).toBe('succeeded');
      expect(shipped(CI_WORKFLOW)).toContain(`branches: ['${initDefaultBranch}']`);
      expect(archgateBaseBranch()).toBe(`origin/${initDefaultBranch}`);
    });
  });
});

describe('failure cases', () => {
  describe('update --adopt with a declared baseBranch git does not accept', () => {
    it.each([[''], ['   '], ['bad..name'], [5]])(
      'exits 2 for %j, names the value and writes nothing',
      async (declared) => {
        // ARRANGE
        const refused = 'invalidCall';
        const named = `baseBranch to ${JSON.stringify(declared)}`;
        const unchanged = 'Nothing was changed.';
        cloneWithOriginHead('main');
        declaring(declared);
        // ACT
        const outcome = await adopt();
        // ASSERT
        expect(outcome.code, outcome.out).toBe(refused);
        expect(outcome.out).toContain(named);
        expect(outcome.out).toContain(unchanged);
        expect(existsSync(join(repo, CI_WORKFLOW))).toBe(false);
      },
    );
  });

  describe('update --adopt with a declared baseBranch that names a ref', () => {
    it.each([['origin/main'], ['refs/heads/main']])(
      'exits 2 for %j, asks for the branch name alone and writes nothing',
      async (declared) => {
        // ARRANGE
        const refused = 'invalidCall';
        const named = `baseBranch to ${JSON.stringify(declared)}, which names a ref, not a branch.`;
        const fix = 'Set it to the branch name alone, such as "main". Nothing was changed.';
        cloneWithOriginHead('main');
        declaring(declared);
        // ACT
        const outcome = await adopt();
        // ASSERT
        expect(outcome.code, outcome.out).toBe(refused);
        expect(outcome.out).toContain(named);
        expect(outcome.out).toContain(fix);
        expect(existsSync(join(repo, CI_WORKFLOW))).toBe(false);
      },
    );
  });

  describe('init --yes with a declared baseBranch git does not accept', () => {
    it.each([['bad..name'], ['origin/main']])(
      'exits 2 for %j, names the value and writes nothing',
      async (declared) => {
        // ARRANGE
        const refused = 'invalidCall';
        const named = `baseBranch to ${JSON.stringify(declared)}`;
        const unchanged = 'Nothing was changed.';
        cloneWithOriginHead('main');
        declaring(declared);
        // ACT
        const outcome = await initYes();
        // ASSERT
        expect(outcome.code, outcome.out).toBe(refused);
        expect(outcome.out).toContain(named);
        expect(outcome.out).toContain(unchanged);
        expect(worktreeChanges()).toBe('');
      },
    );
  });
});

describe('edge cases', () => {
  describe('update --adopt with a declared baseBranch of null', () => {
    it('reads null as no declared value and ships the branch origin/HEAD names', async () => {
      // ARRANGE
      const originHead = 'trunk';
      cloneWithOriginHead(originHead);
      declaring(null);
      // ACT
      const outcome = await adopt();
      // ASSERT
      expect(outcome.code, outcome.out).toBe('succeeded');
      expect(shipped(CI_WORKFLOW)).toContain(`branches: ['${originHead}']`);
    });
  });

  describe('update --adopt with a declared baseBranch git expands to another branch', () => {
    it('exits 2 for @{-1} after a branch switch, though git check-ref-format accepts it', async () => {
      // ARRANGE
      const refused = 'invalidCall';
      const declared = '@{-1}';
      const named = `baseBranch to ${JSON.stringify(declared)}`;
      cloneWithOriginHead('main');
      declaring(declared);
      git('checkout', '--quiet', '-b', 'other');
      // ACT
      const outcome = await adopt();
      // ASSERT
      expect(outcome.code, outcome.out).toBe(refused);
      expect(outcome.out).toContain(named);
      expect(existsSync(join(repo, CI_WORKFLOW))).toBe(false);
    });
  });
});
