import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ExitCode, Io, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitCommand, createUpdateCommand } from '../index.ts';
import { gitTestEnvironment, withPinnedGitConfig } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

let root: AbsolutePath;

const cleanEnvironment = (): Record<string, string> => gitTestEnvironment(process.env);

function git(...args: string[]): string {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

const write = (relative: string, text: string): void => {
  mkdirSync(join(root, relative, '..'), { recursive: true });
  writeFileSync(join(root, relative), text);
};

const read = (relative: string): string => readFileSync(join(root, relative), 'utf8');

function committedRepository(files: Readonly<Record<string, string>>): void {
  git('init', '--quiet', '-b', 'main');
  for (const [relative, text] of Object.entries(files)) write(relative, text);
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'start');
}

interface Outcome {
  code: ExitCode;
  out: string;
  err: string;
  ran: string[];
}

const SPEC_PREFIXED = /^[~^]/;

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

function savedRange(version: string): string {
  if (SPEC_PREFIXED.test(version)) return version;
  if (EXACT_VERSION.test(version)) return `~${version}`;
  return `~${version === '' || version === 'latest' ? '1' : version}.0.0`;
}

function saveDevDependencies(args: readonly string[]): void {
  const specs = args.slice(1).filter((arg) => !arg.startsWith('--'));
  const document = JSON.parse(read('package.json')) as { devDependencies?: Record<string, string> };
  const saved = { ...document.devDependencies };
  for (const spec of specs) {
    const at = spec.lastIndexOf('@');
    saved[at > 0 ? spec.slice(0, at) : spec] = savedRange(at > 0 ? spec.slice(at + 1) : '');
  }
  write('package.json', `${JSON.stringify({ ...document, devDependencies: saved }, null, 2)}\n`);
}

interface Faking {
  readonly npmSaves?: boolean;
  readonly globalConfig?: string;
  readonly folder?: string;
  readonly home?: string;
}

function withHome<P extends ReturnType<typeof nodePorts>>(ports: P, home: string | undefined): P {
  if (home === undefined) return ports;
  const { machine } = ports;
  const baseEnvironment: typeof machine.baseEnvironment = (extra = {}, omit) =>
    machine.baseEnvironment({ HOME: home, ...extra }, omit);
  return { ...ports, machine: { ...machine, baseEnvironment } };
}

function setHooksPathWhenPreparing({ command, args, cwd }: ProcessRequest): void {
  if (command === 'npm' && args.join(' ') === 'run prepare') {
    git('config', '--local', 'core.hooksPath', `${relative(root, cwd)}/.husky/_`);
  }
}

function fakePorts(ran: string[], { npmSaves = false, globalConfig, home }: Faking) {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    ran.push(`${request.command} ${request.args.join(' ')}`);
    if (npmSaves && request.command === 'npm' && request.args[0] === 'install') saveDevDependencies(request.args);
    if (npmSaves) setHooksPathWhenPreparing(request);
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  return withHome(withPinnedGitConfig({ ...real, proc: { ...real.proc, run } }, globalConfig), home);
}

async function runCommand(command: 'init' | 'update', argv: string[], faking: Faking): Promise<Outcome> {
  const ran: string[] = [];
  const ports = fakePorts(ran, faking);
  const create = command === 'init' ? createInitCommand : createUpdateCommand;
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const cwd = (faking.folder === undefined ? root : join(root, faking.folder)) as AbsolutePath;
  const code = await create(ports, { version: '9.9.9' }).run(argv, io, cwd);
  return { code, out, err, ran };
}

const init = (argv: string[], faking: Faking = {}): Promise<Outcome> => runCommand('init', argv, faking);

const update = (argv: string[]): Promise<Outcome> => runCommand('update', argv, { npmSaves: true });

function commitAll(): void {
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'init');
}

const devDependencies = (): Record<string, string> =>
  (JSON.parse(read('package.json')) as { devDependencies: Record<string, string> }).devDependencies;

function freshRoot(): void {
  rmSync(root, { recursive: true, force: true });
  root = realpathSync(mkdtempSync(join(tmpdir(), 'init-existing-'))) as AbsolutePath;
}

const PACKAGE_JSON = `${JSON.stringify({ name: 'app', version: '1.0.0', scripts: { build: 'tsc' } }, null, 2)}\n`;

const MINE = '{ "ignore": ["mine/**"] }\n';

const BYTE_ORDER_MARK = '﻿';

const WORKFLOW = 'name: mine\non: push\njobs: {}\n';

const SKILLS_LOCK = `${JSON.stringify(
  {
    version: 2,
    skills: {
      commit: { source: 'mine/skills', sourceType: 'github', skillPath: 'x/SKILL.md', computedHash: 'a'.repeat(64) },
    },
  },
  null,
  2,
)}\n`;

const packageDeclaring = (field: string, versions: Readonly<Record<string, string>>): string =>
  `${JSON.stringify({ name: 'app', version: '1.0.0', [field]: versions }, null, 2)}\n`;

const packageWithVite = (range: string): string => packageDeclaring('devDependencies', { vite: range });

function lockHolding(versions: Readonly<Record<string, string>>): string {
  const locked = Object.entries(versions).map(([name, version]) => [`node_modules/${name}`, { version, dev: true }]);
  const packages = { '': { name: 'app' }, ...Object.fromEntries(locked) };
  return `${JSON.stringify({ name: 'app', lockfileVersion: 3, packages }, null, 2)}\n`;
}

const lockWithVite = (version: string): string => lockHolding({ vite: version });

const VITE_RANGE_PLANNED = 'vite@^6.4.0';

const VITE_KEPT =
  'keep   vite 5.4.0 (package-lock.json) is outside ^6.4.0 || ^7.0.0 || ^8.0.0, the range hancrafted ships; it is left as is. Run npm install -D "vite@^6.4.0 || ^7.0.0 || ^8.0.0" to move it.';

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'init-existing-'))) as AbsolutePath;
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(`${root}.gitconfig`, { force: true });
  rmSync(`${root}.link`, { force: true });
  rmSync(`${root}.elsewhere`, { recursive: true, force: true });
  rmSync(`${root}.include`, { force: true });
});

function linkedHusky(): void {
  mkdirSync(`${root}.elsewhere/_`, { recursive: true });
  symlinkSync(`${root}.elsewhere`, join(root, '.husky'));
}

function includeConfig(core: Readonly<Record<string, string>>): void {
  const path = `${root}.include`;
  const lines = Object.entries(core).map(([key, value]) => `\t${key} = "${value}"\n`);
  writeFileSync(path, `[core]\n${lines.join('')}`);
  git('config', 'include.path', path);
}

function linkedRoot(): string {
  const link = `${root}.link`;
  symlinkSync(root, link);
  return link;
}

const rootPackage = (prepare: string): string =>
  `${JSON.stringify({ name: 'root', version: '1.0.0', scripts: { prepare }, devDependencies: { husky: '~9.1.7' } }, null, 2)}\n`;

const ROOT_HOOK = 'npm test\n';

const RUNS_HUSKY = 'once npm install runs husky at the root it points core.hooksPath at';

const ROOT_HOOKS = `${RUNS_HUSKY} .husky/_`;

const RUNS_HUSKY_INSTALL =
  'once npm install runs husky install at the root it points core.hooksPath at .husky under husky 8 or .husky/_ under husky 9';

const HAS_HUSKY_FOLDER =
  'once husky runs at the root it points core.hooksPath at .husky/_ under husky 9 or .husky under husky 8';

const rootHuskyReason = (declares: string, points: string): string =>
  `    the root of this repository declares husky with ${declares}; git runs the hooks of one husky folder per repository, so ${points} and stops the hooks in app/.husky, and npm install in app points it back at app/.husky/_ and stops the root's\n    leave husky out with --integrations\n`;

function globalGitConfig(core: Readonly<Record<string, string>>): string {
  const path = `${root}.gitconfig`;
  const lines = Object.entries(core).map(([key, value]) => `\t${key} = "${value}"\n`);
  writeFileSync(path, `[core]\n${lines.join('')}`);
  return path;
}

describe('success cases', () => {
  describe('init --check', () => {
    it('prints the plan of the chosen integrations, asks nothing and changes nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, out, ran } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('Planned changes');
      expect(out).toContain('knip.json');
      expect(out).not.toContain('oxlintrc');
      expect(out).toContain('Preview — nothing was changed.');
      expect(ran).toEqual([]);
      expect(git('status', '--porcelain')).toBe('');
    });

    it('needs no terminal and no integrations list, and asks nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, out } = await init(['--check']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('Preview — nothing was changed.');
    });

    it("previews a keep with update's report and writes nothing", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, out, ran } = await init(['--check', '--integrations=knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('kept file:knip.json');
      expect(out).toContain('init: ');
      expect(out).toContain('Preview — nothing was changed.');
      expect(ran).toEqual([]);
      expect(git('status', '--porcelain')).toBe('');
    });

    it('previews a dirty tree too, since it writes nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      write('notes.txt', 'unsaved\n');
      // ACT
      const { code } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(0);
    });
  });

  describe('init --integrations with --keep', () => {
    it('keeps the file the project has, writes the rest and records the kept part in the manifest', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, ran } = await init(['--integrations=knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe(0);
      expect(read('knip.json')).toBe(MINE);
      const manifest = JSON.parse(read('.hancrafted/manifest.json')) as { parts: Record<string, { policy: string }> };
      expect(manifest.parts['file:knip.json']?.policy).toBe('kept');
      expect(JSON.parse(read('harness.config.json'))).toMatchObject({ integrations: ['knip'] });
      expect(ran.join('\n')).toContain('npm install');
      expect(ran.join('\n')).not.toContain('husky');
    });

    it('records the harness.config.json parts it created, so the next update has nothing to record', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      await init(['--integrations=knip', '--keep=knip.json']);
      // ASSERT
      const manifest = JSON.parse(read('.hancrafted/manifest.json')) as { parts: Record<string, unknown> };
      expect(Object.keys(manifest.parts)).toEqual(
        expect.arrayContaining([
          'json:harness.config.json#/hancraftedVersion',
          'json:harness.config.json#/integrations',
          'json:harness.config.json#/huskyHooks',
        ]),
      );
    });

    it('goes on beside an ESLint config and says it leaves it alone', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'eslint.config.mjs': 'export default [];\n' });
      // ACT
      const { code, out } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('note: ESLint config at eslint.config.mjs stays as it is');
      expect(read('eslint.config.mjs')).toBe('export default [];\n');
    });

    it('keeps a workflow the project already has, written for its own CI', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.github/workflows/ci.yml': WORKFLOW });
      // ACT
      const { code } = await init(['--integrations=github-ci,nightly', '--keep=.github/workflows/ci.yml']);
      // ASSERT
      expect(code).toBe(0);
      expect(read('.github/workflows/ci.yml')).toBe(WORKFLOW);
      expect(read('.github/workflows/nightly.yml')).toContain('nightly');
    });
  });

  describe('init on a package.json with a BOM', () => {
    it('adds the scripts and keeps the BOM and the CRLF', async () => {
      // ARRANGE
      const body = `${BYTE_ORDER_MARK}{\r\n  "name": "app",\r\n  "scripts": { "build": "tsc" }\r\n}\r\n`;
      committedRepository({ 'package.json': body });
      // ACT
      const { code } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(0);
      expect(read('package.json').startsWith(`${BYTE_ORDER_MARK}{\r\n`)).toBe(true);
      expect(read('package.json')).toContain('"knip": "knip"');
      expect(read('package.json')).not.toMatch(/[^\r]\n/);
    });
  });

  describe('init on a project with dev dependencies of its own', () => {
    it('installs only the dev dependencies the judge adds, and leaves a range the project has', async () => {
      // ARRANGE
      const own = { name: 'app', version: '1.0.0', devDependencies: { typescript: '^5.4.0' } };
      committedRepository({ 'package.json': `${JSON.stringify(own, null, 2)}\n` });
      const kept = '^5.4.0';
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=knip'], { npmSaves: true });
      // ASSERT
      expect(code).toBe(0);
      expect(devDependencies().typescript).toBe(kept);
      expect(ran.join('\n')).toContain('knip');
      expect(ran.join('\n')).not.toContain('typescript');
    });

    it('ends with the dev dependencies init --keep ends with', async () => {
      // ARRANGE
      const own = `${JSON.stringify({ name: 'app', version: '1.0.0', devDependencies: { typescript: '^5.4.0' } }, null, 2)}\n`;
      committedRepository({ 'package.json': own });
      await init(['--yes', '--integrations=knip'], { npmSaves: true });
      const plain = devDependencies();
      const shippedKnip = read('knip.json');
      freshRoot();
      committedRepository({ 'package.json': own, 'knip.json': shippedKnip });
      // ACT
      const { code } = await init(['--integrations=knip', '--keep=knip.json'], { npmSaves: true });
      // ASSERT
      expect(code).toBe(0);
      expect(devDependencies()).toEqual(plain);
    });

    it('leaves nothing for a second update to change', async () => {
      // ARRANGE
      const own = { name: 'app', version: '1.0.0', devDependencies: { typescript: '^5.4.0' } };
      committedRepository({ 'package.json': `${JSON.stringify(own, null, 2)}\n` });
      await init(['--yes', '--integrations=knip'], { npmSaves: true });
      commitAll();
      // ACT
      const { code, out } = await update(['--check']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('update: already at 9.9.9');
    });
  });

  describe('init on a project that locks vite', () => {
    it('installs vite at the version package-lock.json locks for vitest', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'package-lock.json': lockWithVite('8.0.0') });
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=vitest,mutation']);
      // ASSERT
      expect(code).toBe(0);
      expect(ran.join('\n')).toContain('vite@8.0.0');
      expect(ran.join('\n')).not.toContain('vite@^');
    });
  });

  describe('init plans on a project that locks vite', () => {
    it('prints the locked vite, never the range, under --dry-run and --check', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'package-lock.json': lockWithVite('8.0.0') });
      // ACT
      const dry = await init(['--dry-run', '--yes', '--integrations=vitest,mutation']);
      const checked = await init(['--check', '--integrations=vitest,mutation']);
      // ASSERT
      expect(dry.out).toContain('vite@8.0.0');
      expect(dry.out).not.toContain(VITE_RANGE_PLANNED);
      expect(checked.out).toContain('vite@8.0.0');
      expect(checked.out).not.toContain(VITE_RANGE_PLANNED);
    });

    it('prints the same locked vite in the plan it applies', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'package-lock.json': lockWithVite('8.0.0') });
      // ACT
      const { out } = await init(['--yes', '--integrations=vitest,mutation']);
      // ASSERT
      expect(out).toContain('vite@8.0.0');
      expect(out).not.toContain(VITE_RANGE_PLANNED);
    });
  });

  describe('init --keep and the commands it does not run', () => {
    it('lists each plan command it skipped, so the project can run it', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, out, ran } = await init(['--integrations=husky,skills,archgate,knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('skipped: ');
      expect(out).toContain('\n  npx husky\n');
      expect(out).toContain("\n  git config core.commentChar ';'\n");
      expect(out).toContain('drive.ts setup');
      expect(ran.join('\n')).not.toContain('npx husky');
    });

    it('leaves npm run prepare off the list when the update effect ran it below the root', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON, 'app/knip.json': MINE });
      // ACT
      const { code, out, ran } = await init(['--integrations=husky,knip', '--keep=knip.json'], {
        folder: 'app',
        npmSaves: true,
      });
      // ASSERT
      expect(code).toBe(0);
      expect(ran).toContain('npm run prepare');
      expect(out).not.toContain('\n  npm run prepare\n');
    });

    it('leaves npm run prepare off the list when a kept package.json below the root has no prepare script', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON, 'app/knip.json': MINE });
      // ACT
      const { code, out } = await init(['--integrations=husky,knip', '--keep=package.json,knip.json'], {
        folder: 'app',
        npmSaves: true,
      });
      // ASSERT
      expect(code).toBe(0);
      expect(out).not.toContain('\n  npm run prepare\n');
      expect(out).toContain('note: package.json has no prepare script');
    });

    it('lists a pinned dev dependency a kept package.json leaves out', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, out } = await init(['--integrations=archgate,knip', '--keep=package.json']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toMatch(/\n {2}npm install --save-dev archgate@\S+\n/);
    });

    it('lists the skipped commands in a preview too', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, out } = await init(['--check', '--integrations=husky,knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('\n  npx husky\n');
      expect(out).not.toContain('adopt: ');
      expect(out).toContain('init: no tool has written this project yet');
    });
  });

  describe('init beside git settings of the machine', () => {
    it('notes a global core.hooksPath and goes on, since husky sets its own in the repository', async () => {
      // ARRANGE
      const globalConfig = globalGitConfig({ hooksPath: '/somewhere/.githooks' });
      // ACT
      const { code, out, err } = await init(['--dry-run', '--yes'], { globalConfig });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
      expect(out).toContain(
        'note: core.hooksPath is /somewhere/.githooks in your global or system git config; once husky sets .husky/_ in this repository, git will not run the hooks in /somewhere/.githooks here',
      );
    });

    it('notes a global core.hooksPath with the folder husky sets when init runs in a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      const globalConfig = globalGitConfig({ hooksPath: '/somewhere/.githooks' });
      // ACT
      const { code, out } = await init(['--dry-run', '--integrations=husky'], { globalConfig, folder: 'app' });
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('once husky sets app/.husky/_ in this repository');
    });

    it('runs the prepare script, not npx husky, and writes it with the move to the root when init runs in a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=husky'], { folder: 'app', npmSaves: true });
      // ASSERT
      expect(code).toBe(0);
      expect(ran).toContain('npm run prepare');
      expect(ran).not.toContain('npx husky');
      expect(read('app/package.json')).toContain('"prepare": "cd .. && husky app/.husky"');
    });

    it('leaves update --check at 0 in the subfolder it set husky up in', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      await init(['--yes', '--integrations=husky'], { folder: 'app', npmSaves: true });
      commitAll();
      // ACT
      const { code, out } = await runCommand('update', ['--check'], { folder: 'app', npmSaves: true });
      // ASSERT
      expect(out).toContain('update: already at 9.9.9');
      expect(code).toBe(0);
    });

    it('plans npm run prepare as an effect, not a skipped command, with --keep in a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON, 'app/knip.json': MINE });
      // ACT
      const { code, out } = await init(['--check', '--integrations=husky,knip', '--keep=knip.json'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain('effect npm run prepare');
      expect(out).not.toContain('\n  npm run prepare\n');
    });

    it('plans core.commentChar ; over a global # and raises no conflict', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      const globalConfig = globalGitConfig({ commentChar: '#' });
      // ACT
      const { code, out, err } = await init(['--check', '--integrations=skills'], { globalConfig });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
      expect(out).toContain('run    git config core.commentChar ;');
    });
  });

  describe('init below a root that may declare husky', () => {
    it('raises no conflict when the root prepare script runs husky for this folder', async () => {
      // ARRANGE
      committedRepository({
        'package.json': rootPackage('husky app/.husky'),
        'app/package.json': PACKAGE_JSON,
      });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(err).not.toContain('conflict hooks');
      expect(code).toBe(0);
    });

    it.each([PACKAGE_JSON, rootPackage('echo husky')])(
      'raises no conflict when the root declares no husky',
      async (pkg) => {
        // ARRANGE
        committedRepository({ 'package.json': pkg, 'app/package.json': PACKAGE_JSON });
        // ACT
        const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
        // ASSERT
        expect(err).not.toContain('conflict hooks');
        expect(code).toBe(0);
      },
    );

    it('raises no conflict when init runs at the root that declares husky', async () => {
      // ARRANGE
      committedRepository({ 'package.json': rootPackage('husky'), '.husky/pre-commit': ROOT_HOOK });
      // ACT
      const { err } = await init(['--check', '--integrations=husky'], {});
      // ASSERT
      expect(err).not.toContain('conflict hooks core.hooksPath');
    });

    it('raises no conflict when husky is left out', async () => {
      // ARRANGE
      committedRepository({
        'package.json': rootPackage('husky'),
        '.husky/pre-commit': ROOT_HOOK,
        'app/package.json': PACKAGE_JSON,
      });
      // ACT
      const { code, err } = await init(['--check', '--integrations=knip'], { folder: 'app' });
      // ASSERT
      expect(err).not.toContain('conflict hooks');
      expect(code).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('init --check', () => {
    it('exits 1 and names each conflict with its diff, and writes nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, err } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict unknown file:knip.json');
      expect(err).toContain('--keep=<path>');
      expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses a promptfoo range the project wrote by hand, the range an older init wrote included', async () => {
      // ARRANGE
      committedRepository({ 'package.json': packageDeclaring('devDependencies', { promptfoo: '~0.127.0' }) });
      const conflict = 'conflict unknown json:package.json#/devDependencies/promptfoo';
      // ACT
      const { code, err, ran } = await init(['--check', '--integrations=eval']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(conflict);
      expect(ran).toEqual([]);
    });
  });

  describe('init', () => {
    it('refuses a workflow the project already has and names the path', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.github/workflows/ci.yml': WORKFLOW });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=github-ci']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict unknown file:.github/workflows/ci.yml');
      expect(read('.github/workflows/ci.yml')).toBe(WORKFLOW);
      expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses a skills-lock.json whose entry pins another commit and names the skill', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'skills-lock.json': SKILLS_LOCK });
      // ACT
      const { code, err } = await init(['--check', '--integrations=skills']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict unknown skill:commit');
    });

    it.each([
      ['invalid JSON', '{ nope'],
      ['a JSON array', '[]\n'],
    ])('exits 1 on a package.json that is %s, before it prints a plan', async (_name, body) => {
      // ARRANGE
      committedRepository({ 'package.json': body });
      // ACT
      const { code, out, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('package.json');
      expect(out).not.toContain('Planned changes');
      expect(read('package.json')).toBe(body);
    });

    it('names the link when package.json is a symbolic link, not a key inside it', async () => {
      // ARRANGE
      write('real-package.json', PACKAGE_JSON);
      symlinkSync('real-package.json', join(root, 'package.json'));
      committedRepository({});
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('package.json is a symbolic link');
      expect(read('real-package.json')).toBe(PACKAGE_JSON);
    });

    it('names a list of another type once, not once per item the plan would add', async () => {
      // ARRANGE
      const settings = `${JSON.stringify({ permissions: { allow: 'Bash(make *)' } }, null, 2)}\n`;
      committedRepository({ 'package.json': PACKAGE_JSON, '.claude/settings.json': settings });
      // ACT
      const { code, err } = await init(['--check', '--integrations=claude-settings']);
      // ASSERT
      expect(code).toBe(1);
      expect(err.match(/not a list/g)).toHaveLength(1);
      expect(err).toContain('init adds items only to a list');
    });

    it('refuses a folder where the harness writes a file', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json/inner.txt': 'x\n' });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('knip.json exists and is not a file');
    });

    it('refuses a file a command would rewrite, and names the command', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'docs/drive/binding.yml': 'mine: 1\n' });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=skills']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('docs/drive/binding.yml exists and `node` would rewrite it');
    });

    it('stops on a project that already holds a manifest', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.hancrafted/manifest.json': '{}\n' });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('hancrafted update');
    });

    it('refuses a --keep path no tool part owns, with exit 2', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip', '--keep=nothing.json']);
      // ASSERT
      expect(code).toBe(2);
      expect(err).toContain('init: --keep names nothing.json');
    });
  });

  describe('init on a project that declares vite outside the shipped range', () => {
    const declared = (): void =>
      committedRepository({ 'package.json': packageWithVite('^5.4.0'), 'package-lock.json': lockWithVite('5.4.0') });

    it('keeps the vite, installs none and says how to move it', async () => {
      // ARRANGE
      declared();
      // ACT
      const { code, out, ran } = await init(['--yes', '--integrations=vitest,mutation']);
      // ASSERT
      expect(code).toBe(0);
      expect(out).toContain(VITE_KEPT);
      expect(ran.join('\n')).not.toContain('vite@');
      expect(devDependencies().vite).toBe('^5.4.0');
    });

    it('says the same under --check and --dry-run', async () => {
      // ARRANGE
      declared();
      // ACT
      const checked = await init(['--check', '--integrations=vitest,mutation']);
      const dry = await init(['--dry-run', '--yes', '--integrations=vitest,mutation']);
      // ASSERT
      expect(checked.out).toContain(VITE_KEPT);
      expect(dry.out).toContain(VITE_KEPT);
    });
  });

  describe('init on a project that declares vite in another field', () => {
    it('installs no vite that dependencies declare inside the range, so npm never moves it to devDependencies', async () => {
      // ARRANGE
      committedRepository({
        'package.json': packageDeclaring('dependencies', { vite: '^8.0.0' }),
        'package-lock.json': lockWithVite('8.0.0'),
      });
      // ACT
      const { code, out, ran } = await init(['--yes', '--integrations=vitest,mutation']);
      // ASSERT
      expect(code).toBe(0);
      expect(ran.join('\n')).not.toContain('vite@');
      expect(out).not.toContain('keep   vite');
    });
  });

  describe('init on a project that declares vitest outside the shipped range', () => {
    it('installs @vitest/coverage-v8 at the declared vitest version and leaves vitest', async () => {
      // ARRANGE
      committedRepository({
        'package.json': packageDeclaring('devDependencies', { vitest: '5.1.1' }),
        'package-lock.json': lockHolding({ vitest: '5.1.1' }),
      });
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=vitest']);
      // ASSERT
      expect(code).toBe(0);
      expect(ran.join('\n')).toContain('@vitest/coverage-v8@5.1.1');
      expect(ran.join('\n')).not.toContain('vitest@>=');
    });
  });

  describe('init beside git hooks of the project', () => {
    it('refuses husky when core.hooksPath names another folder, and names the setting', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.githooks/pre-commit': 'exit 0\n' });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict hooks core.hooksPath');
      expect(err).toContain('core.hooksPath is .githooks in this repository');
      expect(err).toContain('run `git config --local --unset core.hooksPath`');
    });

    it('refuses the .husky folder of husky 8 and says to upgrade husky first', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.husky/pre-commit': 'npm test\n' });
      git('config', 'core.hooksPath', '.husky');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict hooks core.hooksPath');
      expect(err).toContain('core.hooksPath is .husky, where husky 8 runs its hooks');
      expect(err).toContain('upgrade husky to 9, then run init again');
    });

    it('refuses an absolute core.hooksPath to another folder through a symbolic link to the root', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.githooks/pre-commit': 'exit 0\n' });
      git('config', 'core.hooksPath', `${linkedRoot()}/.githooks`);
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict hooks core.hooksPath');
    });

    it('refuses core.hooksPath .githooks from a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict hooks core.hooksPath');
    });

    it("refuses the root's husky folder from a subfolder, and says to leave husky out, not to unset it", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.husky/_');
      const reason = `    core.hooksPath is .husky/_ in this repository, the husky folder of its root; your hooks run from ${root}/.husky/_, and husky in app would point git at app/.husky/_ and stop them\n    leave husky out with --integrations\n`;
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`conflict hooks core.hooksPath\n${reason}`);
      expect(err).not.toContain('--unset core.hooksPath');
    });

    it("refuses the root's husky 8 folder from a subfolder with the root's reason, not the advice to unset it", async () => {
      // ARRANGE
      committedRepository({
        'package.json': PACKAGE_JSON,
        'app/package.json': PACKAGE_JSON,
        '.husky/pre-commit': 'npm test\n',
      });
      git('config', 'core.hooksPath', '.husky');
      const reason = `    core.hooksPath is .husky in this repository, the husky folder of its root; your hooks run from ${root}/.husky, and husky in app would point git at app/.husky/_ and stop them\n    leave husky out with --integrations\n`;
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`conflict hooks core.hooksPath\n${reason}`);
      expect(err).not.toContain('--unset core.hooksPath');
    });

    it.each(['my$app', "bob's", 'a"b'])(
      'refuses husky in the folder %s, whose name the shell would change',
      async (folder) => {
        // ARRANGE
        committedRepository({ 'package.json': PACKAGE_JSON, [`${folder}/package.json`]: PACKAGE_JSON });
        // ACT
        const { code, err } = await init(['--check', '--integrations=husky'], { folder });
        // ASSERT
        expect(code).toBe(1);
        expect(err).toContain('conflict hooks folder');
        expect(err).toContain('leave husky out with --integrations');
      },
    );

    it('refuses core.hooksPath .githooks beside a .husky that is a symbolic link to another folder', async () => {
      // ARRANGE
      linkedHusky();
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('core.hooksPath is .githooks in this repository');
    });

    it('names husky 8 for core.hooksPath .husky when .husky is a symbolic link to another folder', async () => {
      // ARRANGE
      linkedHusky();
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.husky');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('core.hooksPath is .husky, where husky 8 runs its hooks');
    });

    it('refuses core.hooksPath ~/.githooks, read with ~ as the home folder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '~/.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { home: root });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`core.hooksPath is ${root}/.githooks in this repository`);
    });

    it('leaves core.hooksPath as it is and runs no command', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.githooks/pre-commit': 'exit 0\n' });
      git('config', 'core.hooksPath', '.githooks');
      const hooksPath = '.githooks\n';
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(1);
      expect(ran).toEqual([]);
      expect(git('config', '--get', 'core.hooksPath')).toBe(hooksPath);
    });
  });

  describe('init below a root that declares husky but has not installed it', () => {
    it("refuses husky when the root has a .husky folder, and names the root's reason", async () => {
      // ARRANGE
      committedRepository({
        'package.json': PACKAGE_JSON,
        '.husky/pre-commit': ROOT_HOOK,
        'app/package.json': PACKAGE_JSON,
      });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`conflict hooks core.hooksPath\n${rootHuskyReason('the folder .husky', HAS_HUSKY_FOLDER)}`);
    });

    it("refuses husky when the root prepare script runs husky, and names the root's reason", async () => {
      // ARRANGE
      committedRepository({ 'package.json': rootPackage('husky'), 'app/package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(
        `conflict hooks core.hooksPath\n${rootHuskyReason('the prepare script "husky"', ROOT_HOOKS)}`,
      );
    });

    it.each([
      ['husky install', RUNS_HUSKY_INSTALL],
      ['npx husky', ROOT_HOOKS],
      ['is-ci || husky', ROOT_HOOKS],
      ['husky .husky', ROOT_HOOKS],
      ['node_modules/.bin/husky', ROOT_HOOKS],
      ['husky other/.husky', `${RUNS_HUSKY} other/.husky/_`],
    ])('refuses husky when the root prepare script is %s, and names where it points git', async (prepare, points) => {
      // ARRANGE
      committedRepository({ 'package.json': rootPackage(prepare), 'app/package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(rootHuskyReason(`the prepare script ${JSON.stringify(prepare)}`, points));
    });

    it("refuses husky when the root has both, and names both in the root's reason", async () => {
      // ARRANGE
      committedRepository({
        'package.json': rootPackage('husky'),
        '.husky/pre-commit': ROOT_HOOK,
        'app/package.json': PACKAGE_JSON,
      });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky,verify'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(
        `conflict hooks core.hooksPath\n${rootHuskyReason('the folder .husky and the prepare script "husky"', ROOT_HOOKS)}`,
      );
    });

    it("refuses an installed root with the installed root's reason alone", async () => {
      // ARRANGE
      committedRepository({
        'package.json': rootPackage('husky'),
        '.husky/pre-commit': ROOT_HOOK,
        'app/package.json': PACKAGE_JSON,
      });
      git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('core.hooksPath is .husky/_ in this repository, the husky folder of its root');
      expect(err).not.toContain('declares husky');
    });

    it("refuses husky this folder already installed while the root declares husky, and names the root's reason", async () => {
      // ARRANGE
      committedRepository({
        'package.json': rootPackage('husky'),
        '.husky/pre-commit': ROOT_HOOK,
        'app/package.json': PACKAGE_JSON,
      });
      git('config', 'core.hooksPath', 'app/.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(
        `conflict hooks core.hooksPath\n${rootHuskyReason('the folder .husky and the prepare script "husky"', ROOT_HOOKS)}`,
      );
    });
  });

  describe('init beside the comment char of the project', () => {
    it.each([
      ['core.commentChar', '#'],
      ['core.commentString', '#>'],
    ])('refuses a repo-local %s of %s, leaves it and runs no command', async (key, value) => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', key, value);
      // ACT
      const { code, err, ran } = await init(['--yes', '--integrations=skills']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`conflict comment ${key}`);
      expect(err).toContain(`run \`git config --local --unset ${key}\` or \`git config --local ${key} ';'\``);
      expect(ran).toEqual([]);
      expect(git('config', '--local', '--get', key)).toBe(`${value}\n`);
    });
  });

  describe('init beside the comment settings git takes last', () => {
    it.each([
      { firstKey: 'core.commentChar', firstValue: ';', lastKey: 'core.commentString', lastValue: '#' },
      { firstKey: 'core.commentString', firstValue: ';', lastKey: 'core.commentChar', lastValue: '#' },
    ])('refuses $firstKey $firstValue followed by $lastKey $lastValue, since git takes the last', async (order) => {
      // ARRANGE
      const { firstKey, firstValue, lastKey, lastValue } = order;
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', firstKey, firstValue);
      git('config', lastKey, lastValue);
      // ACT
      const { code, err } = await init(['--check', '--integrations=skills']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain(`conflict comment ${lastKey}`);
    });
  });

  describe('init beside comment settings an included config sets', () => {
    it("refuses a repo-local ; that an included config's # follows, since git takes the #", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.commentChar', ';');
      includeConfig({ commentChar: '#' });
      // ACT
      const { code, err } = await init(['--check', '--integrations=skills']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict comment core.commentChar');
    });
  });

  describe('init wording on an existing project', () => {
    it('calls a test script other than the npm placeholder unknown, not edited', async () => {
      // ARRANGE
      const own = { name: 'app', version: '1.0.0', scripts: { test: 'jest' } };
      committedRepository({ 'package.json': `${JSON.stringify(own, null, 2)}\n` });
      // ACT
      const { code, err } = await init(['--check', '--integrations=vitest']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('conflict unknown json:package.json#/scripts/test');
      expect(err).not.toContain('conflict edited');
    });

    it('does not offer --keep for a symbolic link, since no keep takes it', async () => {
      // ARRANGE
      write('real-package.json', PACKAGE_JSON);
      symlinkSync('real-package.json', join(root, 'package.json'));
      committedRepository({});
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip', '--keep=package.json']);
      // ASSERT
      expect(code).toBe(1);
      expect(err).toContain('replace the link with the file it points to');
      expect(err).toContain('--keep takes no symbolic link');
    });
  });
});

describe('edge cases', () => {
  describe('init', () => {
    it('keeps a dangling symlink at a seed path and writes nothing through it', async () => {
      // ARRANGE
      symlinkSync('missing.json', join(root, 'tsconfig.json'));
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
      expect(read('package.json')).toContain('"knip": "knip"');
      expect(spawnSync('test', ['-L', join(root, 'tsconfig.json')]).status).toBe(0);
    });

    it("takes core.hooksPath set to husky's own folder", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const { code } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe(0);
    });

    it.each(['./.husky/_', '.husky/_/', '<root>/.husky/_'])(
      "takes core.hooksPath %s as husky's own folder",
      async (hooksPath) => {
        // ARRANGE
        committedRepository({ 'package.json': PACKAGE_JSON });
        git('config', 'core.hooksPath', hooksPath.replace('<root>', root));
        // ACT
        const { code, err } = await init(['--check', '--integrations=husky']);
        // ASSERT
        expect(err).toBe('');
        expect(code).toBe(0);
      },
    );

    it("takes an absolute core.hooksPath to husky's own folder through a symbolic link to the root", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', `${linkedRoot()}/.husky/_`);
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it("takes core.hooksPath from the root to the subfolder's husky folder when init runs in that subfolder", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', 'app/.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it('takes core.hooksPath .husky/_ when .husky is a symbolic link to another folder', async () => {
      // ARRANGE
      linkedHusky();
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it("takes core.hooksPath ~/.husky/_ as husky's own folder when the home folder is the root", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '~/.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { home: root });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it("takes a repo-local # that an included config's ; follows as the comment string ;", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.commentChar', '#');
      includeConfig({ commentChar: ';' });
      // ACT
      const { code, err } = await init(['--check', '--integrations=skills']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it.each([
      { firstKey: 'core.commentString', firstValue: '#', lastKey: 'core.commentChar', lastValue: ';' },
      { firstKey: 'core.commentChar', firstValue: '#', lastKey: 'core.commentString', lastValue: ';' },
    ])('takes $firstKey $firstValue followed by $lastKey $lastValue as the comment string ;', async (order) => {
      // ARRANGE
      const { firstKey, firstValue, lastKey, lastValue } = order;
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', firstKey, firstValue);
      git('config', lastKey, lastValue);
      const planned = 'git config core.commentChar';
      // ACT
      const { code, err, out } = await init(['--check', '--integrations=skills']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
      expect(out).not.toContain(planned);
    });

    it('ignores a repo-local # comment char when skills is not chosen', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.commentChar', '#');
      // ACT
      const { code, err } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe(0);
    });

    it('ignores core.hooksPath when husky is not chosen', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe(0);
    });
  });
});
