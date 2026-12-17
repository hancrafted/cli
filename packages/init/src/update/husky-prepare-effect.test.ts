import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ExitCode, Io, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUpdateCommand } from '../index.ts';
import { SILENT } from '../testing.ts';
import { canonical } from './canonical.pure.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

const REAL = nodePorts(treeAssets(sourceTreeRoot()));
const PACKAGE_JSON = {
  name: 'adopter',
  private: true,
  type: 'module',
  devDependencies: { husky: '^9.1.7', 'lint-staged': '^16.0.0', typescript: '^5.9.0' },
  scripts: { prepare: 'husky' },
};
const PREPARE: Locator = { kind: 'json', path: relPath('package.json'), pointer: '/scripts/prepare' };
const MOVE_INTO_FOLDER = /^cd .*\|\| exit 1\n/m;

interface Outcome {
  code: ExitCode;
  out: string;
  npm: ProcessRequest[];
}

let root: string;
let repo: string;

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

function commitAll(message: string): void {
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', message);
}

async function update(cwd: string, argv: string[] = [], npmCode = 0): Promise<Outcome> {
  const npm: ProcessRequest[] = [];
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return REAL.proc.run(request);
    if (request.command === 'npm') npm.push(request);
    return request.command === 'npm' ? { ...SILENT, code: npmCode } : SILENT;
  };
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const ports = { ...REAL, proc: { ...REAL.proc, run } };
  const code = await createUpdateCommand(ports, { version: '9.9.9' }).run(argv, io, cwd as AbsolutePath);
  return { code, out, npm };
}

function seedBeforeFolderPattern(cwd: string): void {
  const hooks = ['pre-commit', 'pre-push'];
  const manifestPath = join(cwd, '.hancrafted/manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { parts: Record<string, unknown> };
  const digest = digester(REAL.hash);
  const package_ = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof PACKAGE_JSON;
  writeFileSync(
    join(cwd, 'package.json'),
    `${JSON.stringify({ ...package_, scripts: { ...package_.scripts, prepare: 'husky' } }, null, 2)}\n`,
  );
  manifest.parts[partKey(PREPARE)] = { digest: digest(canonical(PREPARE, '"husky"')), policy: 'tool' };
  for (const hook of hooks) {
    const path = join(cwd, '.husky', hook);
    const locator: Locator = { kind: 'block', path: relPath(`.husky/${hook}`), name: 'checks', comment: 'hash' };
    const old = readFileSync(path, 'utf8').replace(MOVE_INTO_FOLDER, '');
    writeFileSync(path, old);
    const body = old.slice(
      old.indexOf('# harness:begin checks\n') + '# harness:begin checks\n'.length,
      old.indexOf('# harness:end checks'),
    );
    manifest.parts[partKey(locator)] = { comment: 'hash', digest: digest(canonical(locator, body)), policy: 'tool' };
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

async function adopter(folder: string): Promise<string> {
  const cwd = join(repo, folder);
  mkdirSync(cwd, { recursive: true });
  const config = {
    baseBranch: 'main',
    adrPacks: [],
    integrations: ['husky', 'verify'],
    huskyHooks: ['pre-commit', 'pre-push'],
  };
  writeFileSync(join(cwd, 'package.json'), `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`);
  writeFileSync(join(cwd, 'harness.config.json'), `${JSON.stringify({ ...config, oxlintRules: [] }, null, 2)}\n`);
  commitAll(`base ${folder}`);
  const adopted = await update(cwd, ['--adopt', '--force']);
  if (adopted.code !== 0) throw new Error(`adopt exited ${adopted.code}: ${adopted.out}`);
  commitAll(`adopt ${folder}`);
  return cwd;
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'husky-prepare-')));
  repo = join(root, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '--quiet', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'repo\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('an adopter below the root whose prepare script an older binary wrote as husky', () => {
    it('plans npm run prepare, and runs it in the folder after the files are written', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      commitAll('an older binary wrote prepare as husky');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('effect npm run prepare');
      expect(outcome.npm.map(({ args, cwd: ranIn }) => [args.join(' '), ranIn])).toEqual([['run prepare', cwd]]);
      expect(readFileSync(join(cwd, 'package.json'), 'utf8')).toContain('cd .. && husky app/.husky');
    });

    it('plans npm run prepare in --check and writes and runs nothing', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      commitAll('an older binary wrote prepare as husky');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root whose prepare script is already the folder pattern', () => {
    it('plans and runs nothing', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('an adopter below the root whose npm run prepare fails', () => {
    it('exits 3 and puts the files back', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      commitAll('an older binary wrote prepare as husky');
      const before = readFileSync(join(cwd, 'package.json'), 'utf8');
      // ACT
      const outcome = await update(cwd, [], 1);
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(readFileSync(join(cwd, 'package.json'), 'utf8')).toBe(before);
    });
  });
});

describe('edge cases', () => {
  describe('an adopter at the root whose prepare script an older binary wrote as husky install', () => {
    it('replaces it and never plans npm run prepare', async () => {
      // ARRANGE
      const cwd = await adopter('');
      const manifestPath = join(cwd, '.hancrafted/manifest.json');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { parts: Record<string, unknown> };
      manifest.parts[partKey(PREPARE)] = {
        digest: digester(REAL.hash)(canonical(PREPARE, '"husky install"')),
        policy: 'tool',
      };
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      const package_ = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof PACKAGE_JSON;
      writeFileSync(
        join(cwd, 'package.json'),
        `${JSON.stringify({ ...package_, scripts: { prepare: 'husky install' } }, null, 2)}\n`,
      );
      commitAll('an older binary wrote prepare as husky install');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.out).toContain('replace json:package.json#/scripts/prepare');
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });
});
