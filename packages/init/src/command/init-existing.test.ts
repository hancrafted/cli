import { spawnSync } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONFIG, writtenIn } from '../config/project-setup.testing.ts';
import {
  commitAll,
  committedRepository,
  freshRoot,
  git,
  init,
  MINE,
  PACKAGE_JSON,
  read,
  root,
  startEachTestInEmptyFolder,
  update,
  write,
} from './testing/existing-project.impure.ts';

const devDependencies = (): Record<string, string> =>
  (JSON.parse(read('package.json')) as { devDependencies: Record<string, string> }).devDependencies;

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

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('init --check', () => {
    it('prints the plan of the chosen integrations, asks nothing and changes nothing', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, out, ran } = await init(['--check', '--integrations=knip']);
      // ASSERT
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
      expect(out).toContain('Preview — nothing was changed.');
    });

    it("previews a keep with update's report and writes nothing", async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, out, ran } = await init(['--check', '--integrations=knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
    });
  });

  describe('init --integrations with --keep', () => {
    it('keeps the file the project has, writes the rest and records the kept part in the manifest', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, ran } = await init(['--integrations=knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(read('knip.json')).toBe(MINE);
      const manifest = JSON.parse(read('.hancrafted/manifest.json')) as { parts: Record<string, { policy: string }> };
      expect(manifest.parts['file:knip.json']?.policy).toBe('kept');
      expect(writtenIn(read(CONFIG)).init?.integrations).toEqual(['knip']);
      expect(ran.join('\n')).toContain('npm install');
      expect(ran.join('\n')).not.toContain('husky');
    });

    it('records the hancrafted.config.yaml parts it created, so the next update has nothing to record', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      await init(['--integrations=knip', '--keep=knip.json']);
      // ASSERT
      const manifest = JSON.parse(read('.hancrafted/manifest.json')) as { parts: Record<string, unknown> };
      expect(Object.keys(manifest.parts)).toEqual(
        expect.arrayContaining([
          'yaml:hancrafted.config.yaml#/hancraftedVersion',
          'yaml:hancrafted.config.yaml#/init/integrations',
          'yaml:hancrafted.config.yaml#/verify/gitHooks',
        ]),
      );
    });

    it('goes on beside an ESLint config and says it leaves it alone', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'eslint.config.mjs': 'export default [];\n' });
      // ACT
      const { code, out } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out).toContain('note: ESLint config at eslint.config.mjs stays as it is');
      expect(read('eslint.config.mjs')).toBe('export default [];\n');
    });

    it('keeps a workflow the project already has, written for its own CI', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.github/workflows/ci.yml': WORKFLOW });
      // ACT
      const { code } = await init(['--integrations=github-ci,nightly', '--keep=.github/workflows/ci.yml']);
      // ASSERT
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
      expect(out).not.toContain('\n  npm run prepare\n');
      expect(out).toContain('note: package.json has no prepare script');
    });

    it('lists a pinned dev dependency a kept package.json leaves out', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, out } = await init(['--integrations=archgate,knip', '--keep=package.json']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out).toMatch(/\n {2}npm install --save-dev archgate@\S+\n/);
    });

    it('lists the skipped commands in a preview too', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json': MINE });
      // ACT
      const { code, out } = await init(['--check', '--integrations=husky,knip', '--keep=knip.json']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out).toContain('\n  npx husky\n');
      expect(out).not.toContain('adopt: ');
      expect(out).toContain('init: no tool has written this project yet');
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
      expect(code).toBe('answeredNo');
      expect(err).toContain('conflict unknown file:knip.json');
      expect(err).toContain('--keep=<path>');
      expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses a promptfoo range the project wrote by hand, the range an older init wrote included', async () => {
      // ARRANGE
      committedRepository({ 'package.json': packageDeclaring('devDependencies', { promptfoo: '~0.127.0' }) });
      const conflict = 'conflict unknown json:package.json#/devDependencies/promptfoo';
      // ACT
      const { code, err, ran } = await init(['--check', '--integrations=evals']);
      // ASSERT
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
      expect(err.match(/not a list/g)).toHaveLength(1);
      expect(err).toContain('init adds items only to a list');
    });

    it('refuses a folder where the harness writes a file', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'knip.json/inner.txt': 'x\n' });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('knip.json exists and is not a file');
    });

    it('refuses a file a command would rewrite, and names the command', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, 'docs/drive/binding.yml': 'mine: 1\n' });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=skills']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('docs/drive/binding.yml exists and `node` would rewrite it');
    });

    it('stops on a project that already holds a manifest', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON, '.hancrafted/manifest.json': '{}\n', [CONFIG]: '{}\n' });
      // ACT
      const { code, err } = await init(['--yes']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err).toContain('hancrafted update');
    });

    it('refuses a --keep path no tool part owns, with exit 2', async () => {
      // ARRANGE
      committedRepository({ 'package.json': PACKAGE_JSON });
      // ACT
      const { code, err } = await init(['--yes', '--integrations=knip', '--keep=nothing.json']);
      // ASSERT
      expect(code).toBe('invalidCall');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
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
      expect(code).toBe('succeeded');
      expect(ran.join('\n')).toContain('@vitest/coverage-v8@5.1.1');
      expect(ran.join('\n')).not.toContain('vitest@>=');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('answeredNo');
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
      expect(code).toBe('succeeded');
      expect(read('package.json')).toContain('"knip": "knip"');
      expect(spawnSync('test', ['-L', join(root, 'tsconfig.json')]).status).toBe(0);
    });
  });
});
