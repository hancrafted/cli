import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, InterruptSignal, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CONFIG, setupAt, writtenIn } from '../config/project-setup.testing.ts';
import { createInitCommand } from '../index.ts';
import { gitTestEnvironment, withPinnedGitConfig } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

let root: AbsolutePath;
let cwd: AbsolutePath;

const cleanEnvironment = (): Record<string, string> => gitTestEnvironment(process.env);

function git(...args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

const write = (relative: string, text: string): void => writeFileSync(join(cwd, relative), text);

const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');

function committedRepository(files: Readonly<Record<string, string>>): void {
  git('init', '--quiet', '-b', 'main');
  for (const [relative, text] of Object.entries(files)) write(relative, text);
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'start');
}

interface Answer {
  code: Outcome;
  out: string;
  err: string;
}

const isHusky = (request: ProcessRequest): boolean => request.command === 'npx' && request.args[0] === 'husky';

const isGitDiff = (request: ProcessRequest): boolean => request.command === 'git' && request.args[0] === 'diff';

interface Scenario {
  failing?: string;
  restoreFails?: boolean;
  interruptOn?: string;
  signal?: InterruptSignal;
}

function sideEffectOf(request: ProcessRequest): void {
  if (isHusky(request)) git('config', 'core.hooksPath', '.husky/_');
  if (request.command === 'npm') createdByNpm();
}

async function init(argv: string[], scenario: Scenario = {}): Promise<Answer> {
  const { failing, restoreFails = false, interruptOn, signal = 'SIGINT' } = scenario;
  const real = nodePorts(assets);
  const handlers: ((signal: InterruptSignal) => void)[] = [];
  const onInterrupt = (handler: (signal: InterruptSignal) => void) => {
    handlers.push(handler);
    return () => undefined;
  };
  const run = async (request: ProcessRequest) => {
    if (restoreFails && isGitDiff(request)) return { code: 128, stdout: '', stderr: '', milliseconds: 0 };
    if (request.command === 'git') return real.proc.run(request);
    sideEffectOf(request);
    if (request.command === interruptOn) for (const handler of handlers) handler(signal);
    return { code: request.command === failing ? 1 : 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  const ports = withPinnedGitConfig({
    ...real,
    machine: { ...real.machine, onInterrupt },
    proc: { ...real.proc, run },
  });
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const code = await createInitCommand(ports, setupAt(ports, cwd, '9.9.9')).run(argv, io, placeAt(cwd));
  return { code, out, err };
}

const listing = (relative = '.'): string[] => readdirSync(join(cwd, relative)).sort();

function createdByNpm(): void {
  mkdirSync(join(cwd, 'node_modules', 'x'), { recursive: true });
  write('node_modules/x/index.js', 'module.exports = 1;\n');
}

function insideIgnoredFolder(): void {
  committedRepository({ 'README.md': '# parent\n', '.gitignore': 'tmp/\n' });
  cwd = join(root, 'tmp', 'app') as AbsolutePath;
  mkdirSync(cwd, { recursive: true });
}

const everyPath = (): string => git('status', '--porcelain', '--ignored', '--untracked-files=all');

const PACKAGE_JSON = `${JSON.stringify({ name: 'app', version: '1.0.0', scripts: { build: 'tsc' } }, null, 2)}\n`;

const NPM_INIT_MANIFEST = {
  name: 'app',
  version: '1.0.0',
  main: 'index.js',
  scripts: { test: 'echo "Error: no test specified" && exit 1' },
  license: 'ISC',
  type: 'commonjs',
};

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'init-safety-'))) as AbsolutePath;
  cwd = root;
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('init --yes on a clean repository', () => {
    it('keeps the scripts the project already has and adds the missing ones', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('succeeded');
      const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
      expect(scripts).toMatchObject({ build: 'tsc', test: 'vitest run' });
    });
  });

  describe('init --yes on the package.json that npm init -y writes', () => {
    it('replaces npm placeholders: type commonjs, the failing test script and main index.js', async () => {
      // ARRANGE
      committedRepository({ 'package.json': `${JSON.stringify(NPM_INIT_MANIFEST, null, 2)}\n` });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect({ code, err }).toEqual({ code: 'succeeded', err: '' });
      const manifest = JSON.parse(read('package.json')) as Record<string, unknown>;
      expect(manifest).toMatchObject({ type: 'module', scripts: { test: 'vitest run' } });
      expect(manifest).not.toHaveProperty('main');
    });

    it('shows the old and new value of each npm placeholder it replaces in the plan', async () => {
      // ARRANGE
      committedRepository({ 'package.json': `${JSON.stringify(NPM_INIT_MANIFEST, null, 2)}\n` });
      // ACT
      const { out } = await init(['--yes', '--dry-run']);
      // ASSERT
      const line = out.split('\n').find((entry) => entry.startsWith('merge  package.json keys:'));
      expect(line).toBe('merge  package.json keys: type "commonjs" -> "module", engines, main "index.js" -> removed');
    });
  });
});

describe('failure cases', () => {
  describe('init --yes', () => {
    it('refuses a working tree with uncommitted changes and changes nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      write('notes.txt', 'draft\n');
      const before = listing();
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('uncommitted changes');
      expect(listing()).toEqual(before);
    });

    it('refuses a folder that is neither empty nor a git repository', async () => {
      // ARRANGE
      write('package.json', PACKAGE_JSON);
      const before = listing();
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('not a git repository');
      expect(listing()).toEqual(before);
    });

    it('refuses a non-empty folder that a parent repository ignores', async () => {
      // ARRANGE
      insideIgnoredFolder();
      write('notes.txt', 'draft\n');
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('not empty');
      expect(listing()).toEqual(['notes.txt']);
    });

    it('refuses to replace a script the project defines differently, and names it', async () => {
      // ARRANGE
      const manifest = `${JSON.stringify({ name: 'app', scripts: { test: 'jest' } }, null, 2)}\n`;
      committedRepository({ 'package.json': manifest });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('conflict unknown json:package.json#/scripts/test');
      expect(read('package.json')).toBe(manifest);
      expect(git('status', '--porcelain')).toBe('');
    });

    it.each(['null\n', '[]\n', '"mine"\n', '5\n'])(
      'refuses a package.json of %j as not an object and puts the tree back',
      async (manifest) => {
        // ARRANGE
        committedRepository({ 'package.json': manifest });
        const named = 'package.json: the root holds';
        // ACT
        const { code, err, out } = await init(['--yes']);
        // ASSERT
        expect(code).toBe('answeredNo');
        expect(err).toContain(named);
        expect(out).not.toContain('Planned changes');
        expect(read('package.json')).toBe(manifest);
        expect(git('status', '--porcelain')).toBe('');
      },
    );

    it('refuses to overwrite an existing tool config, and names it', async () => {
      // ARRANGE
      const knip = '{ "ignore": ["mine/**"] }\n';
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': knip });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('knip.json');
      expect(read('knip.json')).toBe(knip);
      expect(git('status', '--porcelain')).toBe('');
    });

    it.each([
      [
        'package.json',
        { name: 'app', engines: 'node >= 18' },
        'package.json: /engines holds "node >= 18", not an object',
      ],
      [
        '.claude/settings.json',
        { permissions: { allow: 'Bash(make *)' } },
        '.claude/settings.json: /permissions/allow holds "Bash(make *)", not a list',
      ],
      [
        '.claude/settings.json',
        { permissions: { allow: { mine: 1 } } },
        '.claude/settings.json: /permissions/allow holds {"mine":1}, not a list',
      ],
      [
        '.claude/settings.json',
        { permissions: 'ask' },
        '.claude/settings.json: /permissions holds "ask", not an object',
      ],
    ])('refuses to replace a value in %s whose type differs from the plan, and names it', async (path, value, line) => {
      // ARRANGE
      const contents = `${JSON.stringify(value, null, 2)}\n`;
      mkdirSync(join(cwd, '.claude'));
      committedRepository({ 'package.json': PACKAGE_JSON, [path]: contents });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain(line);
      expect(read(path)).toBe(contents);
      expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses to replace the .npmrc block the project changed, and names the block', async () => {
      // ARRANGE
      const npmrc = '# harness:begin\nsave-prefix=^\n# harness:end\n';
      committedRepository({ 'package.json': PACKAGE_JSON, '.npmrc': npmrc });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('conflict unknown block:.npmrc#');
      expect(read('.npmrc')).toBe(npmrc);
    });

    it('refuses a regular file where the harness puts a rules link, and names it', async () => {
      // ARRANGE
      const rules = join(cwd, '.claude', 'rules');
      const notes = '# my notes\n';
      mkdirSync(rules, { recursive: true });
      committedRepository({ 'package.json': PACKAGE_JSON, '.claude/rules/hadr-001-adr-content.md': notes });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('.claude/rules/hadr-001-adr-content.md');
      expect(read('.claude/rules/hadr-001-adr-content.md')).toBe(notes);
      expect(git('status', '--porcelain')).toBe('');
    });

    it('puts a clean repository back as it was when a command fails, so a re-run works', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'README.md': '# app\n' });
      const expected = ['.git', 'README.md', 'package.json'];
      // ACT
      const failed = await init(['--yes'], { failing: 'npm' });
      const tree = { status: git('status', '--porcelain', '--ignored'), files: listing() };
      const rerun = await init(['--yes']);
      // ASSERT
      expect(failed.code).toBe('environmentFailed');
      expect(failed.err).toContain('back as it was');
      expect(tree).toEqual({ status: '', files: expected });
      expect(rerun.code).toBe('succeeded');
    });

    it('puts the project back as it was when it is interrupted during an install, so a re-run works', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'README.md': '# app\n' });
      const expected = ['.git', 'README.md', 'package.json'];
      // ACT
      const interrupted = await init(['--yes'], { interruptOn: 'npm' });
      const tree = { status: git('status', '--porcelain', '--ignored'), files: listing() };
      const rerun = await init(['--yes']);
      // ASSERT
      expect(interrupted.code).toBe('interrupted');
      expect(interrupted.err).toBe('init: stopped by SIGINT. The project is back as it was before init.\n');
      expect(tree).toEqual({ status: '', files: expected });
      expect(rerun.code).toBe('succeeded');
    });

    it('logs no command after the interrupt, since none of them runs', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { out } = await init(['--yes'], { interruptOn: 'npm' });
      // ASSERT
      const lastLine = out.trimEnd().split('\n').at(-1) ?? '';
      expect(lastLine.trim()).toMatch(/^install npm i -D /);
    });

    it('exits 143 when SIGTERM stops it, as a process killed by SIGTERM does', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes'], { interruptOn: 'npm', signal: 'SIGTERM' });
      // ASSERT
      expect({ code, err }).toEqual({
        code: 'terminated',
        err: 'init: stopped by SIGTERM. The project is back as it was before init.\n',
      });
    });
  });
});

describe('edge cases', () => {
  describe('init --yes on a project that holds its index.js', () => {
    it('keeps main index.js, since it names a file the project has', async () => {
      // ARRANGE
      const manifest = { name: 'app', version: '1.0.0', main: 'index.js' };
      committedRepository({ 'package.json': `${JSON.stringify(manifest, null, 2)}\n`, 'index.js': 'export {};\n' });
      // ACT
      const { code } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(JSON.parse(read('package.json'))).toMatchObject({ main: 'index.js', type: 'module' });
    });
  });

  describe('init --yes on a project that already has a hancrafted.config.yaml', () => {
    it('adds the integrations that were chosen and are not listed, and keeps the order and the comments', async () => {
      // ARRANGE
      const config = '# ours\ninit:\n  integrations: [oxfmt] # first\n  lintRules: []\n';
      committedRepository({ 'package.json': PACKAGE_JSON, [CONFIG]: config });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect({ code, err }).toEqual({ code: 'succeeded', err: '' });
      expect(writtenIn(read(CONFIG)).init?.integrations).toEqual(['oxfmt', 'knip']);
      expect(read(CONFIG)).toContain('# ours');
      expect(listing()).toContain('.oxfmtrc.json');
    });

    it('adds the choices that are missing and keeps the rest, recorded version included', async () => {
      // ARRANGE
      const config = 'hancraftedVersion: 0.0.1\nproject:\n  baseBranch: trunk # ours\n';
      committedRepository({ 'package.json': PACKAGE_JSON, 'hancrafted.config.yaml': config });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect({ code, err }).toEqual({ code: 'succeeded', err: '' });
      expect(read(CONFIG).startsWith(config)).toBe(true);
      expect(writtenIn(read(CONFIG)).init?.integrations).toContain('archgate');
    });
  });

  describe('init --yes', () => {
    it('removes what it wrote inside a folder that held only ignored files, so a re-run works', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.gitignore': '.claude/settings.local.json\nsecrets/\n' });
      mkdirSync(join(cwd, '.claude'));
      mkdirSync(join(cwd, 'secrets'));
      write('.claude/settings.local.json', '{ "model": "mine" }\n');
      write('secrets/token', 'abc\n');
      const before = everyPath();
      // ACT
      const failed = await init(['--yes'], { failing: 'npm' });
      const after = { paths: everyPath(), claude: listing('.claude'), secrets: listing('secrets') };
      const rerun = await init(['--yes', '--dry-run']);
      // ASSERT
      expect(failed.code).toBe('environmentFailed');
      expect(after).toEqual({ paths: before, claude: ['settings.local.json'], secrets: ['token'] });
      expect(read('.claude/settings.local.json')).toBe('{ "model": "mine" }\n');
      expect(rerun.code).toBe('succeeded');
    });

    it('empties a folder it started from empty when a command fails', async () => {
      // ARRANGE
      // ACT
      const { code } = await init(['--yes'], { failing: 'npx' });
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(listing()).toEqual([]);
    });

    it('empties a folder that a parent repository ignores, and restores its git config, when a command fails', async () => {
      // ARRANGE
      insideIgnoredFolder();
      const parent = { paths: everyPath(), config: git('config', '--local', '--list') };
      // ACT
      const { code } = await init(['--yes'], { failing: 'node' });
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(listing()).toEqual([]);
      expect({ paths: everyPath(), config: git('config', '--local', '--list') }).toEqual(parent);
    });

    it('reports an interrupt and a failed restore, and does not claim the project is back', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes'], { interruptOn: 'npm', restoreFails: true });
      // ASSERT
      expect(code).toBe('interrupted');
      expect(err).toMatch(/^init: stopped by SIGINT\.\nPutting the project back failed too: /);
      expect(err).not.toContain('back as it was');
    });

    it('reports both the failure and a failed restore, and does not claim the project is back', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes'], { failing: 'npm', restoreFails: true });
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(err).toContain('npm install --save-dev');
      expect(err).toContain('git diff --name-only --relative -z exited with code 128');
      expect(err).not.toContain('back as it was');
    });

    it('restores the repository and its git config after a failure late in the run', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      const config = git('config', '--local', '--list');
      // ACT
      const { code } = await init(['--yes'], { failing: 'node' });
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(git('status', '--porcelain', '--ignored')).toBe('');
      expect(git('config', '--local', '--list')).toBe(config);
      expect(read('package.json')).toBe(PACKAGE_JSON);
    });
  });
});
