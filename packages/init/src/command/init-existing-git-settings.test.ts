import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  commitAll,
  committedRepository,
  git,
  init,
  MINE,
  PACKAGE_JSON,
  read,
  root,
  runCommand,
  startEachTestInEmptyFolder,
} from './testing/existing-project.impure.ts';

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

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('init beside git settings of the machine', () => {
    it('notes a global core.hooksPath and goes on, since husky sets its own in the repository', async () => {
      // ARRANGE
      const globalConfig = globalGitConfig({ hooksPath: '/somewhere/.githooks' });
      // ACT
      const { code, out, err } = await init(['--dry-run', '--yes'], { globalConfig });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
      expect(out).toContain('once husky sets app/.husky/_ in this repository');
    });

    it('runs the prepare script, not npx husky, and writes it with the move to the root when init runs in a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      // ACT
      const { code, ran } = await init(['--yes', '--integrations=husky'], { folder: 'app', npmSaves: true });
      // ASSERT
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });

    it('plans npm run prepare as an effect, not a skipped command, with --keep in a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON, 'app/knip.json': MINE });
      // ACT
      const { code, out } = await init(['--check', '--integrations=husky,knip', '--keep=knip.json'], { folder: 'app' });
      // ASSERT
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
        expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });
  });
});

describe('failure cases', () => {
  describe('init beside git hooks of the project', () => {
    it('refuses husky when core.hooksPath names another folder, and names the setting', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.githooks/pre-commit': 'exit 0\n' });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
      expect(err).toContain('conflict hooks core.hooksPath');
    });

    it('refuses core.hooksPath .githooks from a subfolder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
        expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
      expect(err).toContain('core.hooksPath is .husky, where husky 8 runs its hooks');
    });

    it('refuses core.hooksPath ~/.githooks, read with ~ as the home folder', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '~/.githooks');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { home: root });
      // ASSERT
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
      expect(err).toContain(`conflict hooks core.hooksPath\n${rootHuskyReason('the folder .husky', HAS_HUSKY_FOLDER)}`);
    });

    it("refuses husky when the root prepare script runs husky, and names the root's reason", async () => {
      // ARRANGE
      committedRepository({ 'package.json': rootPackage('husky'), 'app/package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
      expect(err).toContain('conflict comment core.commentChar');
    });
  });
});

describe('edge cases', () => {
  describe('init', () => {
    it("takes core.hooksPath set to husky's own folder", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const { code } = await init(['--check', '--integrations=husky']);
      // ASSERT
      expect(code).toBe('succeeded');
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
        expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });

    it("takes core.hooksPath from the root to the subfolder's husky folder when init runs in that subfolder", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'app/package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', 'app/.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { folder: 'app' });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });

    it("takes core.hooksPath ~/.husky/_ as husky's own folder when the home folder is the root", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '~/.husky/_');
      // ACT
      const { code, err } = await init(['--check', '--integrations=husky'], { home: root });
      // ASSERT
      expect(err).toBe('');
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });

    it('ignores core.hooksPath when husky is not chosen', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      git('config', 'core.hooksPath', '.githooks');
      // ACT
      const { code } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe('succeeded');
    });
  });
});
