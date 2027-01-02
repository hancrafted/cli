import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { configText, setupAt } from '../config/project-setup.testing.ts';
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

interface Answer {
  code: Outcome;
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

function hooksPathOf(cwd: string): string {
  const result = spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], { cwd, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '';
}

function commitAll(message: string): void {
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', message);
}

function setHooksPath(cwd: string): void {
  const folder = relative(repo, cwd);
  mkdirSync(join(cwd, '.husky', '_'), { recursive: true });
  writeFileSync(join(cwd, '.husky', '_', 'husky.sh'), 'husky\n');
  git(repo, 'config', '--local', 'core.hooksPath', `${folder}/.husky/_`);
}

interface Running {
  readonly npmCode?: number;
  readonly huskyOff?: boolean;
  readonly hooksStaySet?: boolean;
  readonly globalConfig?: string;
}

async function update(cwd: string, argv: string[] = [], running: Running = {}): Promise<Answer> {
  const { npmCode = 0, huskyOff = false, hooksStaySet = true, globalConfig } = running;
  const npm: ProcessRequest[] = [];
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return REAL.proc.run(request);
    if (request.command === 'npm') {
      npm.push(request);
      if (request.args.join(' ') === 'run prepare' && hooksStaySet) setHooksPath(request.cwd);
    }
    return request.command === 'npm' ? { ...SILENT, code: npmCode } : SILENT;
  };
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const { machine } = REAL;
  const baseEnvironment: typeof machine.baseEnvironment = (extra = {}, omit) =>
    machine.baseEnvironment(
      { ...(globalConfig === undefined ? {} : { GIT_CONFIG_GLOBAL: globalConfig }), ...extra },
      omit,
    );
  const variables = { ...machine.variables, HUSKY: huskyOff ? '0' : undefined };
  const ports = { ...REAL, machine: { ...machine, variables, baseEnvironment }, proc: { ...REAL.proc, run } };
  const code = await createUpdateCommand(ports, setupAt(ports, cwd, '9.9.9')).run(
    argv,
    io,
    placeAt(cwd as AbsolutePath),
  );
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
  git(repo, 'config', '--local', '--unset', 'core.hooksPath');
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

function baseAdopter(folder: string, manifest: object = PACKAGE_JSON): string {
  const cwd = join(repo, folder);
  mkdirSync(cwd, { recursive: true });
  const config = configText({ integrations: ['husky', 'verify'], lintRules: [], hooks: ['pre-commit', 'pre-push'] });
  writeFileSync(join(cwd, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(cwd, 'hancrafted.config.yaml'), config);
  commitAll(`base ${folder}`);
  return cwd;
}

async function adopter(folder: string): Promise<string> {
  const cwd = baseAdopter(folder);
  const adopted = await update(cwd, ['--adopt', '--force']);
  if (adopted.code !== 'succeeded') throw new Error(`adopt exited ${adopted.code}: ${adopted.out}`);
  rmSync(join(cwd, '.husky', '_'), { recursive: true, force: true });
  commitAll(`adopt ${folder}`);
  if (folder !== '') git(repo, 'config', '--local', 'core.hooksPath', `${folder}/.husky/_`);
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root whose prepare script is already the folder pattern while other parts are stale', () => {
    function seedFolderPrepareWithStaleHooks(cwd: string): void {
      seedBeforeFolderPattern(cwd);
      const manifestPath = join(cwd, '.hancrafted/manifest.json');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { parts: Record<string, unknown> };
      const package_ = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof PACKAGE_JSON;
      const folderPrepare = 'cd .. && husky app/.husky';
      writeFileSync(
        join(cwd, 'package.json'),
        `${JSON.stringify({ ...package_, scripts: { ...package_.scripts, prepare: folderPrepare } }, null, 2)}\n`,
      );
      manifest.parts[partKey(PREPARE)] = {
        digest: digester(REAL.hash)(canonical(PREPARE, JSON.stringify(folderPrepare))),
        policy: 'tool',
      };
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    }

    it('lists the effect and exits 1 in --check, as the plain update counts it', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedFolderPrepareWithStaleHooks(cwd);
      commitAll('prepare set by hand while the hook blocks are old');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain('effect npm run prepare');
      expect(outcome.out).not.toContain('note: hooks are not installed');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root that gets husky and the folder prepare script in the same update', () => {
    it('installs the dependencies before it runs npm run prepare', async () => {
      // ARRANGE
      const cwd = baseAdopter('app', { name: 'adopter', private: true, type: 'module', devDependencies: {} });
      // ACT
      const outcome = await update(cwd, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.npm.map(({ args }) => args[0])).toEqual(['install', 'run']);
    });
  });

  describe('an adopter below the root whose core.hooksPath was deleted after a migration', () => {
    it('exits 0 in --check with a note, since hooks state alone is no drift, and runs nothing', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('note: hooks are not installed in app; run npm run prepare there');
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.out).toContain('update: already at 9.9.9');
      expect(outcome.npm).toEqual([]);
    });

    it('runs npm run prepare, then plans nothing on the next run', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const first = await update(cwd);
      const second = await update(cwd);
      // ASSERT
      expect(first.npm.map(({ args, cwd: ranIn }) => [args.join(' '), ranIn])).toEqual([['run prepare', cwd]]);
      expect(hooksPathOf(cwd)).toBe('app/.husky/_');
      expect(second.code).toBe('succeeded');
      expect(second.npm).toEqual([]);
    });

    it('exits 0 in --check without the note once update repaired it', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      await update(cwd);
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toContain('hooks are not installed');
    });
  });

  describe('an adopter below the root run with HUSKY=0 in the environment', () => {
    it('plans and runs no npm run prepare in update, says why, and exits 0', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const outcome = await update(cwd, [], { huskyOff: true });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(
        'note: hooks are not installed in app because HUSKY=0 is set; run npm run prepare there',
      );
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });

    it('exits 0 in --check with the note', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const outcome = await update(cwd, ['--check'], { huskyOff: true });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('because HUSKY=0 is set');
    });

    it('still writes the folder pattern into package.json, and runs no npm run prepare', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      commitAll('an older binary wrote prepare as husky');
      // ACT
      const outcome = await update(cwd, [], { huskyOff: true });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(readFileSync(join(cwd, 'package.json'), 'utf8')).toContain('cd .. && husky app/.husky');
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root whose prepare script is already the folder pattern', () => {
    it('plans and runs nothing when core.hooksPath points at the folder', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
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
      const tracked = ['package.json', '.husky/pre-commit', '.husky/pre-push', '.hancrafted/manifest.json'];
      const before = tracked.map((path) => readFileSync(join(cwd, path), 'utf8'));
      // ACT
      const outcome = await update(cwd, [], { npmCode: 1 });
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(tracked.map((path) => readFileSync(join(cwd, path), 'utf8'))).toEqual(before);
      expect(hooksPathOf(cwd)).toBe('');
      expect(existsSync(join(cwd, '.husky', '_'))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('an adopter below the root whose npm run prepare leaves core.hooksPath unset', () => {
    it('says the hooks are still not installed, and exits 0', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const outcome = await update(cwd, [], { hooksStaySet: false });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.npm.map(({ args }) => args.join(' '))).toEqual(['run prepare']);
      expect(outcome.out).toContain('note: npm run prepare ran, but core.hooksPath is still not app/.husky/_');
    });

    it('stays quiet when core.hooksPath is set afterwards', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      // ACT
      const outcome = await update(cwd);
      // ASSERT
      expect(outcome.out).not.toContain('is still not');
    });
  });

  describe('an adopter below the root whose global git config sets core.hooksPath', () => {
    it('plans nothing and prints no note when the global value is the folder own husky folder', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      const globalConfig = join(root, 'global-config');
      writeFileSync(globalConfig, `[core]\n\thooksPath = ${join(cwd, '.husky', '_')}\n`);
      // ACT
      const outcome = await update(cwd, ['--check'], { globalConfig });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toContain('hooks are not installed');
      expect(outcome.out).not.toContain('effect npm run prepare');
    });

    it('counts a global folder of another kind as not installed, and says so in --check', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      const globalConfig = join(root, 'global-config');
      writeFileSync(globalConfig, `[core]\n\thooksPath = ${join(root, 'elsewhere')}\n`);
      // ACT
      const outcome = await update(cwd, ['--check'], { globalConfig });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('note: hooks are not installed in app; run npm run prepare there');
    });
  });

  describe('an adopter below the root, kept on a package.json with no prepare script', () => {
    it('says the hooks will not run, names the script to add, and runs no npm run prepare', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      const package_ = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as typeof PACKAGE_JSON;
      const scripts = Object.fromEntries(Object.entries(package_.scripts).filter(([name]) => name !== 'prepare'));
      writeFileSync(join(cwd, 'package.json'), `${JSON.stringify({ ...package_, scripts }, null, 2)}\n`);
      git(repo, 'config', '--local', '--unset', 'core.hooksPath');
      commitAll('the project dropped its prepare script');
      // ACT
      const outcome = await update(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(
        'note: package.json has no prepare script, so the hooks in this folder will not run',
      );
      expect(outcome.out).toContain('set it to "cd .. && husky app/.husky" and run npm run prepare');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root, kept on the prepare script an older binary wrote as husky', () => {
    it('says the hooks will not run, and runs no npm run prepare', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      commitAll('an older binary wrote prepare as husky');
      // ACT
      const outcome = await update(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('kept json:package.json#/scripts/prepare');
      expect(outcome.out).toContain('note: package.json keeps the prepare script "husky"');
      expect(outcome.out).toContain('the hooks in this folder will not run');
      expect(outcome.npm).toEqual([]);
    });

    it('stays quiet when core.hooksPath already points at the folder', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      seedBeforeFolderPattern(cwd);
      git(repo, 'config', '--local', 'core.hooksPath', 'app/.husky/_');
      commitAll('an older binary wrote prepare as husky');
      // ACT
      const outcome = await update(cwd, ['--keep=package.json']);
      // ASSERT
      expect(outcome.out).not.toContain('will not run');
      expect(outcome.npm).toEqual([]);
    });
  });

  describe('an adopter below the root whose repository sets core.hooksPath to a folder of its own', () => {
    it('plans nothing, since husky would take the hooks folder away', async () => {
      // ARRANGE
      const cwd = await adopter('app');
      git(repo, 'config', '--local', 'core.hooksPath', '.githooks');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.out).not.toContain('effect npm run prepare');
      expect(outcome.out).not.toContain('hooks are not installed');
    });
  });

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
