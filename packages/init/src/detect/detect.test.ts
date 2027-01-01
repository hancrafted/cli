import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { detect } from './detect.impure.ts';

const CWD = '/project' as AbsolutePath;

interface Repository {
  remote?: string;
  head?: string;
  initBranch?: string;
  commentSettings?: readonly string[];
  localCommentSettings?: readonly string[];
  workingTreeRoot?: string;
  localHooksPath?: string;
  globalHooksPath?: string;
}

const answered = (stdout: string | undefined): ProcessResult => ({
  code: stdout === undefined ? 1 : 0,
  stdout: stdout ?? '',
  stderr: '',
  milliseconds: 0,
});

const COMMENT_KEYS = '^core\\.comment(char|string)$';

const listed = (entries: readonly string[] | undefined): string | undefined =>
  entries === undefined ? undefined : entries.map((entry) => `${entry}\0`).join('');

function gitAnswers(repository: Repository, request: ProcessRequest): string | undefined {
  const key = request.args.join(' ');
  const table: Record<string, string | undefined> = {
    'symbolic-ref --short refs/remotes/origin/HEAD':
      repository.head === undefined ? undefined : `origin/${repository.head}`,
    'config init.defaultBranch': repository.initBranch,
    'remote get-url origin': repository.remote,
    [`config --null --get-regexp ${COMMENT_KEYS}`]: listed(repository.commentSettings),
    [`config --local --includes --null --get-regexp ${COMMENT_KEYS}`]: listed(repository.localCommentSettings),
    'rev-parse --show-toplevel': repository.workingTreeRoot,
    'config --local --type=path --get core.hooksPath': repository.localHooksPath,
    'config --type=path --get core.hooksPath': repository.localHooksPath ?? repository.globalHooksPath,
  };
  return table[key];
}

const factsOf = (
  files: Record<string, string> = {},
  repository: Repository = {},
  layout: Pick<MemorySeed, 'directories' | 'symlinks'> = {},
) => {
  const seed: MemorySeed = {
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [`${CWD}/${name}`, text])),
    directories: [CWD, ...(layout.directories ?? [])],
    symlinks: layout.symlinks,
    respond: (request) => answered(gitAnswers(repository, request)),
  };
  return detect(memoryPorts(seed), CWD);
};

const pkg = (value: object): Record<string, string> => ({ 'package.json': JSON.stringify(value) });

describe('success cases', () => {
  describe('detect — git settings', () => {
    it('reads the packageGlob that harness.config.json names', async () => {
      // ARRANGE
      const files = { 'harness.config.json': JSON.stringify({ packageGlob: ['packages/*/src'] }) };
      // ACT
      const actual = (await factsOf(files)).packageGlob;
      // ASSERT
      expect(actual).toEqual(['packages/*/src']);
    });

    it('reads a core.hooksPath the repository sets as its own', async () => {
      // ARRANGE
      const repository = { localHooksPath: '.githooks', globalHooksPath: '/somewhere/.githooks' };
      // ACT
      const actual = (await factsOf({}, repository)).hooksPath;
      // ASSERT
      expect(actual).toEqual({ scope: 'local', value: '.githooks', target: { kind: 'other' } });
    });

    it('reads a core.hooksPath only the global or system config sets as inherited', async () => {
      // ARRANGE
      const repository = { globalHooksPath: '/somewhere/.githooks' };
      // ACT
      const actual = (await factsOf({}, repository)).hooksPath;
      // ASSERT
      expect(actual).toEqual({ scope: 'inherited', value: '/somewhere/.githooks', target: { kind: 'other' } });
    });

    it('resolves a relative core.hooksPath against the root of the working tree, not the project folder', async () => {
      // ARRANGE
      const repository = { localHooksPath: 'project/.husky/_', workingTreeRoot: '/' };
      // ACT
      const actual = (await factsOf({}, repository)).hooksPath?.target;
      // ASSERT
      expect(actual).toEqual({ kind: 'husky' });
    });

    it.each([
      ['.husky/_', { kind: 'husky' }],
      ['.husky', { kind: 'husky8' }],
      ['/elsewhere/hooks/_', { kind: 'husky' }],
      ['.githooks', { kind: 'other' }],
    ])('reads core.hooksPath %s by real path when .husky is a link to another folder', async (hooksPath, expected) => {
      // ARRANGE
      const repository = { localHooksPath: hooksPath, workingTreeRoot: CWD };
      const layout = { directories: ['/elsewhere/hooks/_'], symlinks: { [`${CWD}/.husky`]: '/elsewhere/hooks' } };
      // ACT
      const actual = (await factsOf({}, repository, layout)).hooksPath?.target;
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it("reads the root's husky folder from a subfolder as the root's, naming the subfolder", async () => {
      // ARRANGE
      const repository = { localHooksPath: '.husky/_', workingTreeRoot: '/' };
      // ACT
      const actual = (await factsOf({}, repository)).hooksPath?.target;
      // ASSERT
      expect(actual).toEqual({ kind: 'rootHusky', hooks: '/.husky/_', folder: 'project' });
    });

    it("reads the root's husky 8 folder from a subfolder as the root's, naming the subfolder", async () => {
      // ARRANGE
      const repository = { localHooksPath: '.husky', workingTreeRoot: '/' };
      // ACT
      const actual = (await factsOf({}, repository)).hooksPath?.target;
      // ASSERT
      expect(actual).toEqual({ kind: 'rootHusky', hooks: '/.husky', folder: 'project' });
    });

    it.each([
      ['a subfolder of the working tree', '/', 'project'],
      ['the root of the working tree', CWD, ''],
      ['a folder outside any repository', undefined, ''],
    ])('reads the folder init runs in, relative to the root, for %s', async (_name, workingTreeRoot, expected) => {
      // ARRANGE
      const repository = { workingTreeRoot };
      // ACT
      const actual = (await factsOf({}, repository)).gitFolder;
      // ASSERT
      expect(actual).toBe(expected);
    });

    it('reads the comment settings the repository sets, and none the global config sets', async () => {
      // ARRANGE
      const local = {
        commentSettings: ['core.commentchar\n#', 'core.commentchar\n#', 'core.commentstring\n//'],
        localCommentSettings: ['core.commentchar\n#', 'core.commentstring\n//'],
      };
      const global = { commentSettings: ['core.commentchar\n#'] };
      // ACT
      const facts = [await factsOf({}, local), await factsOf({}, global)];
      // ASSERT
      expect(facts.map((fact) => fact.localCommentSettings)).toEqual([
        [
          { key: 'core.commentChar', value: '#' },
          { key: 'core.commentString', value: '//' },
        ],
        [],
      ]);
    });
  });

  describe('detect', () => {
    it('reads default branch from origin/HEAD, host from the remote, npm from the lockfile', async () => {
      // ARRANGE
      const repository = { remote: 'git@github.com:acme/app.git', head: 'trunk' };
      // ACT
      const facts = await factsOf({ 'package-lock.json': '{}' }, repository);
      // ASSERT
      expect(facts).toMatchObject({ defaultBranch: 'trunk', host: 'github', packageManager: 'npm' });
    });

    it('accepts an https GitHub remote', async () => {
      // ARRANGE
      const repository = { remote: 'https://github.com/acme/app.git' };
      // ACT
      const actual = (await factsOf({}, repository)).host;
      // ASSERT
      expect(actual).toBe('github');
    });

    it('defaults to npm, no host and main for a bare directory', async () => {
      // ARRANGE
      // ACT
      const actual = await factsOf();
      // ASSERT
      expect(actual).toMatchObject({ defaultBranch: 'main', host: 'none', packageManager: 'npm' });
    });

    it('falls back to the configured init.defaultBranch when origin/HEAD is not set', async () => {
      // ARRANGE
      const repository = { initBranch: 'develop' };
      // ACT
      const actual = (await factsOf({}, repository)).defaultBranch;
      // ASSERT
      expect(actual).toBe('develop');
    });

    it('reports API-dependent tools found in package.json', async () => {
      // ARRANGE
      const files = pkg({ devDependencies: { 'ts-jest': '1.0.0', typedoc: '1.0.0', left: '1.0.0' } });
      // ACT
      const actual = (await factsOf(files)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual(['ts-jest', 'typedoc']);
    });

    it.each([
      'ts-node',
      'ts-loader',
      'ts-morph',
      '@rollup/plugin-typescript',
      'rollup-plugin-dts',
      'svelte-check',
      'astro',
      'fork-ts-checker-webpack-plugin',
    ])('reports %s as needing the TypeScript compiler API', async (tool) => {
      // ARRANGE
      const files = pkg({ devDependencies: { [tool]: '1.0.0' } });
      // ACT
      const actual = (await factsOf(files)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual([tool]);
    });

    it('reads the comment string git will strip as the last commentChar or commentString it reads, unset meaning #', async () => {
      // ARRANGE
      const stringFirst = { commentSettings: ['core.commentstring\n//', 'core.commentchar\n;'] };
      const charFirst = { commentSettings: ['core.commentchar\n;', 'core.commentstring\n//'] };
      // ACT
      const facts = [await factsOf({}, stringFirst), await factsOf({}, charFirst), await factsOf()];
      // ASSERT
      expect(facts.map((fact) => fact.commentString)).toEqual([';', '//', '#']);
    });
  });

  describe('detect — TypeScript facts', () => {
    it('reads the major version of the declared TypeScript range', async () => {
      // ARRANGE
      const files = pkg({ devDependencies: { typescript: '~7.0.2' } });
      // ACT
      const actual = (await factsOf(files)).typescriptMajor;
      // ASSERT
      expect(actual).toBe(7);
    });

    it('prefers the installed TypeScript over the declared range', async () => {
      // ARRANGE
      const files = {
        ...pkg({ devDependencies: { typescript: '^5.0.0' } }),
        'node_modules/typescript/package.json': JSON.stringify({ version: '6.0.3' }),
      };
      // ACT
      const actual = (await factsOf(files)).typescriptMajor;
      // ASSERT
      expect(actual).toBe(6);
    });

    it('does not report tsup when its config switches type declarations off', async () => {
      // ARRANGE
      const files = {
        ...pkg({ devDependencies: { tsup: '8.0.0' } }),
        'tsup.config.ts': '// dts: true is off here\nexport default { entry: ["src/index.ts"], dts: false };',
      };
      // ACT
      const actual = (await factsOf(files)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('detect — existing harness', () => {
    it.each([
      ['.archgate/config.json', '.archgate/'],
      ['eslint.config.mjs', 'eslint.config.mjs'],
      ['.eslintrc.json', '.eslintrc.json'],
    ])('names %s as an existing toolchain', async (file, named) => {
      // ARRANGE
      const files = { [file]: '{}' };
      // ACT
      const actual = (await factsOf(files)).existing.map((finding) => finding.where);
      // ASSERT
      expect(actual).toEqual([named]);
    });

    it('names an installed typescript-eslint', async () => {
      // ARRANGE
      const files = pkg({ devDependencies: { 'typescript-eslint': '^8.0.0' } });
      // ACT
      const actual = (await factsOf(files)).existing.map((finding) => finding.where);
      // ASSERT
      expect(actual).toEqual(['typescript-eslint']);
    });
  });

  describe('detect — unsupported setups', () => {
    it.each([
      ['pnpm-lock.yaml', 'pnpm'],
      ['yarn.lock', 'yarn'],
      ['bun.lock', 'bun'],
    ])('reads %s as the %s package manager', async (lockfile, name) => {
      // ARRANGE
      const files = { [lockfile]: '' };
      // ACT
      const actual = (await factsOf(files)).packageManager;
      // ASSERT
      expect(actual).toBe(name);
    });

    it.each([
      ['https://git.example.org/acme/app.git', 'git.example.org'],
      ['git@gitlab.com:acme/app.git', 'gitlab.com'],
      ['ssh://git@Code.Corp.test:2222/acme/app.git', 'code.corp.test'],
    ])('names the host of the origin remote %s', async (remote, name) => {
      // ARRANGE
      const repository = { remote };
      // ACT
      const actual = (await factsOf({}, repository)).remoteHost;
      // ASSERT
      expect(actual).toBe(name);
    });

    it('names no remote host when the project has no origin', async () => {
      // ARRANGE
      // ACT
      const actual = (await factsOf()).remoteHost;
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('reads a GitLab remote as the gitlab host', async () => {
      // ARRANGE
      const repository = { remote: 'https://gitlab.com/acme/app.git' };
      // ACT
      const actual = (await factsOf({}, repository)).host;
      // ASSERT
      expect(actual).toBe('gitlab');
    });
  });
});

describe('edge cases', () => {
  describe('detect — TypeScript facts', () => {
    it('has no TypeScript major when none is declared or installed', async () => {
      // ARRANGE
      const files = pkg({});
      // ACT
      const actual = (await factsOf(files)).typescriptMajor;
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('treats a dist-tag range as the newest so it is never downgraded', async () => {
      // ARRANGE
      const files = pkg({ devDependencies: { typescript: 'latest' } });
      // ACT
      const actual = (await factsOf(files)).typescriptMajor;
      // ASSERT
      expect(actual).toBeGreaterThanOrEqual(7);
    });

    it('reports tsup only when its config builds type declarations', async () => {
      // ARRANGE
      const base = pkg({ devDependencies: { tsup: '8.0.0' } });
      const without = { ...base, 'tsup.config.ts': 'export default { entry: ["src/index.ts"] };' };
      const withTypes = { ...base, 'tsup.config.ts': 'export default { entry: ["src/index.ts"], dts: true };' };
      // ACT
      const actual = [(await factsOf(without)).apiDependentTools, (await factsOf(withTypes)).apiDependentTools];
      // ASSERT
      expect(actual).toEqual([[], ['tsup (dts)']]);
    });
  });

  describe('detect', () => {
    it('treats an unreadable package.json as having no dependencies', async () => {
      // ARRANGE
      const files = { 'package.json': '{ not json' };
      // ACT
      const actual = (await factsOf(files)).apiDependentTools;
      // ASSERT
      expect(actual).toEqual([]);
    });

    it.each(['null', '[]', '"mine"', '5'])('treats a package.json of %s as having no dependencies', async (text) => {
      // ARRANGE
      const files = { 'package.json': text, 'harness.config.json': text };
      // ACT
      const actual = await factsOf(files);
      // ASSERT
      expect([actual.apiDependentTools, actual.typescriptMajor]).toEqual([[], undefined]);
    });
  });
});
