import { describe, expect, it } from 'vitest';
import { CONFIG_FILE, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  commitAll,
  commitConfig,
  commitFiles,
  filesIn,
  has,
  MANIFEST_FILE,
  pushBranches,
  read,
  repository,
  run,
  scriptsOf,
  setUpProject,
  toolCalls,
} from './support/project.ts';

const WORKFLOW = '.github/workflows/ci.yml';
const SEVERAL_INTEGRATIONS = 'oxfmt,github-ci,agent-docs,husky,verify,markdown-harness';

describe('success cases', () => {
  describe('update on a project in sync', () => {
    it.each([[[]], [['--check']]])('exits 0, writes nothing and runs no tool with %j', (flags) => {
      // ARRANGE
      const project = setUpProject(SEVERAL_INTEGRATIONS);
      const before = filesIn(project.folder);
      // ACT
      const { status } = run(project, ['update', ...flags]);
      // ASSERT
      expect(status).toBe(0);
      expect(filesIn(project.folder)).toEqual(before);
      expect(toolCalls(project)).toEqual([]);
    });
  });

  describe('update after a change of what the project needs', () => {
    it('replaces a file that is still as hancrafted wrote it, and is in sync afterwards', () => {
      // ARRANGE
      const project = setUpProject(SEVERAL_INTEGRATIONS);
      const branch = 'develop';
      commitConfig(project, { baseBranch: branch });
      // ACT
      const { status, stdout } = run(project, ['update']);
      commitAll(project);
      const check = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toContain(WORKFLOW);
      expect(pushBranches(read(project, WORKFLOW))).toEqual([branch]);
      expect(check.status).toBe(0);
    });

    it('creates the parts of an integration that the config adds and installs its tool', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      commitConfig(project, { integrations: ['oxfmt', 'knip'] });
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(has(project, 'knip.json')).toBe(true);
      expect(scriptsOf(project)).toMatchObject({ knip: 'knip' });
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^npm install --save-dev .*\bknip\b/));
    });

    it('deletes the parts of an integration that the config drops and names its package', () => {
      // ARRANGE
      const project = setUpProject('oxfmt,knip', { 'src/index.js': 'run();\n' });
      commitConfig(project, { integrations: ['knip'] });
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toMatch(/\boxfmt\b/);
      expect(has(project, '.oxfmtrc.json')).toBe(false);
      expect(scriptsOf(project)).not.toHaveProperty('format');
      expect(has(project, 'knip.json')).toBe(true);
      expect(has(project, 'src/index.js')).toBe(true);
    });
  });

  describe('update --check on a project with a due change', () => {
    it('names the file, exits 1 and writes nothing', () => {
      // ARRANGE
      const project = setUpProject('github-ci');
      commitConfig(project, { baseBranch: 'develop' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toContain(WORKFLOW);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});

describe('failure cases', () => {
  describe('update on a tree with uncommitted changes', () => {
    it('refuses to write, exits 1 and changes nothing', () => {
      // ARRANGE
      const project = setUpProject('github-ci');
      commitConfig(project, { baseBranch: 'develop' });
      writeFiles(project.folder, { 'note.txt': 'not committed\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('uncommitted');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update on a project it cannot read', () => {
    it('exits 2 and points to init when the project was never set up', () => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain('hancrafted init');
      expect(filesIn(project.folder)).toEqual(before);
    });

    it.each([
      ['of an unknown version', '{ "schema": 99, "writer": "99.0.0", "parts": {} }\n'],
      ['that is not JSON', '{\n'],
    ])('exits 2 and changes nothing for a manifest %s', (_name, manifest) => {
      // ARRANGE
      const project = setUpProject('github-ci');
      commitConfig(project, { baseBranch: 'develop' });
      commitFiles(project, { [MANIFEST_FILE]: manifest });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain('manifest');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update with a config that is not readable', () => {
    it('exits 2 and changes nothing', () => {
      // ARRANGE
      const project = setUpProject('github-ci');
      commitFiles(project, { [CONFIG_FILE]: '{\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(2);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update with arguments it cannot use', () => {
    it.each([[['--nope']], [['--keep=.oxfmtrc.json', '--force=.oxfmtrc.json']]])(
      'exits 2 and changes nothing for %j',
      (args) => {
        // ARRANGE
        const project = setUpProject('oxfmt');
        const before = filesIn(project.folder);
        // ACT
        const { status, stderr } = run(project, ['update', ...args]);
        // ASSERT
        expect(status).toBe(2);
        expect(stderr).toContain('usage');
        expect(filesIn(project.folder)).toEqual(before);
      },
    );
  });
});

describe('edge cases', () => {
  describe('update on a project in sync with uncommitted changes', () => {
    it('exits 0, because it has nothing to write', () => {
      // ARRANGE
      const project = setUpProject('github-ci');
      writeFiles(project.folder, { 'note.txt': 'not committed\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update --check on a tree with uncommitted changes', () => {
    it('reports what is due and does not refuse the tree', () => {
      // ARRANGE
      const project = setUpProject('github-ci');
      commitConfig(project, { baseBranch: 'develop' });
      writeFiles(project.folder, { 'note.txt': 'not committed\n' });
      // ACT
      const { status, stdout, stderr } = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toContain(WORKFLOW);
      expect(stderr).not.toContain('uncommitted');
    });
  });

  describe('update on a Windows checkout', () => {
    it('reads CRLF line endings as the same text and stays in sync', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      commitFiles(project, { '.oxfmtrc.json': read(project, '.oxfmtrc.json').replaceAll('\n', '\r\n') });
      // ACT
      const { status } = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
    });
  });
});
