import { symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  commitAll,
  emptyFolder,
  filesIn,
  has,
  jsonOf,
  MANIFEST_FILE,
  read,
  repository,
  run,
  scriptsOf,
  toolCalls,
} from './support/project.ts';

const OWN_FORMAT_CONFIG = '{ "printWidth": 77 }\n';

describe('success cases', () => {
  describe('init beside files of the project', () => {
    it('adds its parts and keeps the scripts, the ignored paths and the files that were there', () => {
      // ARRANGE
      const ownScript = 'node build.js';
      const ownDependencies = { 'left-pad': '1.3.0' };
      const ownTypeScriptConfig = '{ "files": [] }\n';
      const project = repository({
        'package.json': JSON.stringify({ name: 'mine', scripts: { build: ownScript }, dependencies: ownDependencies }),
        '.gitignore': 'secret/\n',
        'tsconfig.json': ownTypeScriptConfig,
        'src/index.js': 'run();\n',
      });
      // ACT
      const { status } = run(project, ['init', '--integrations=oxfmt,vitest']);
      // ASSERT
      expect(status).toBe(0);
      expect(jsonOf(project, 'package.json')).toMatchObject({ name: 'mine', dependencies: ownDependencies });
      expect(scriptsOf(project)).toMatchObject({ build: ownScript, format: 'oxfmt .' });
      expect(read(project, '.gitignore').split('\n')).toEqual(expect.arrayContaining(['secret/', 'coverage/']));
      expect(read(project, 'tsconfig.json')).toBe(ownTypeScriptConfig);
      expect(read(project, 'src/index.js')).toBe('run();\n');
    });

    it('keeps every permission and setting the project gave its agent', () => {
      // ARRANGE
      const settingsFile = '.claude/settings.json';
      const allow = ['Bash(make deploy)', 'WebFetch(domain:example.com)'];
      const deny = ['Read(./secret/**)'];
      const env = { OWN_VARIABLE: '1' };
      const project = repository({ [settingsFile]: JSON.stringify({ permissions: { allow, deny }, env }) });
      // ACT
      const { status } = run(project, ['init', '--integrations=claude-settings']);
      // ASSERT
      const settings = jsonOf(project, settingsFile);
      expect(status).toBe(0);
      expect(settings).toMatchObject({ env });
      expect(settings.permissions).toMatchObject({
        allow: expect.arrayContaining(allow) as unknown,
        deny: expect.arrayContaining(deny) as unknown,
      });
    });
  });

  describe('init --keep', () => {
    it('keeps the named file, writes the rest and leaves update nothing to do', () => {
      // ARRANGE
      const project = repository({ '.oxfmtrc.json': OWN_FORMAT_CONFIG });
      // ACT
      const { status } = run(project, ['init', '--integrations=oxfmt,github-ci', '--keep=.oxfmtrc.json']);
      commitAll(project);
      const check = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, '.oxfmtrc.json')).toBe(OWN_FORMAT_CONFIG);
      expect(has(project, '.github/workflows/ci.yml')).toBe(true);
      expect(check.status).toBe(0);
    });

    it('names the command it did not run, so that the project can switch its hooks on', () => {
      // ARRANGE
      const project = repository({ '.oxfmtrc.json': OWN_FORMAT_CONFIG });
      // ACT
      const { status, stdout } = run(project, ['init', '--integrations=oxfmt,husky', '--keep=.oxfmtrc.json']);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toMatch(/npx husky|npm run prepare/);
    });
  });
});

describe('failure cases', () => {
  describe('init beside a file it would have to replace', () => {
    it.each([[[]], [['--check']]])('names the file, shows its text, exits 1 and writes nothing with %j', (flags) => {
      // ARRANGE
      const project = repository({ '.oxfmtrc.json': OWN_FORMAT_CONFIG });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt,github-ci', ...flags]);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('.oxfmtrc.json');
      expect(stderr).toContain('"printWidth": 77');
      expect(filesIn(project.folder)).toEqual(before);
      expect(toolCalls(project)).toEqual([]);
    });

    it('refuses to replace a script of the same name and names it', () => {
      // ARRANGE
      const project = repository({ 'package.json': JSON.stringify({ scripts: { format: 'prettier .' } }) });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toMatch(/package\.json.*format/);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('init beside a symbolic link', () => {
    it('refuses to replace the link or to write through it', () => {
      // ARRANGE
      const project = repository({ shared: 'mine\n' });
      symlinkSync('shared', join(project.folder, '.gitignore'));
      commitAll(project);
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=vitest']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('.gitignore');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('init beside git hooks of the project', () => {
    it('refuses husky when git already runs the hooks of another folder, and leaves that setting', () => {
      // ARRANGE
      const ownHooks = '.githooks';
      const project = repository({ 'README.md': 'mine\n' });
      git(project.folder, 'config', 'core.hooksPath', ownHooks);
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=husky']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('core.hooksPath');
      expect(git(project.folder, 'config', 'core.hooksPath')).toBe(ownHooks);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('init where a failure could lose work', () => {
    it('refuses a repository with uncommitted changes', () => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      writeFiles(project.folder, { 'README.md': 'not committed\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('uncommitted');
      expect(filesIn(project.folder)).toEqual(before);
    });

    it('refuses a folder that holds files and is not a git repository', () => {
      // ARRANGE
      const project = emptyFolder();
      writeFiles(project.folder, { 'README.md': 'mine\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('git init');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('init on a project it does not support', () => {
    it('refuses another package manager than npm and names it', () => {
      // ARRANGE
      const project = repository({ 'yarn.lock': '' });
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('yarn');
      expect(has(project, MANIFEST_FILE)).toBe(false);
    });

    it('refuses the GitHub workflows when origin is on another host and names the host', () => {
      // ARRANGE
      const project = repository();
      git(project.folder, 'remote', 'add', 'origin', 'https://gitlab.com/example/project.git');
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=github-ci']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('gitlab.com');
      expect(filesIn(project.folder)).toEqual({});
    });
  });
});

describe('edge cases', () => {
  describe('init --keep', () => {
    it('exits 2 and writes nothing for a path that no chosen integration writes', () => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt', '--keep=README.md']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain('README.md');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});
