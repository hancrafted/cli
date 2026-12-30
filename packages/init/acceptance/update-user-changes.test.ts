import { describe, expect, it } from 'vitest';
import { git } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  commitAll,
  commitConfig,
  commitFiles,
  filesIn,
  has,
  type Project,
  pushBranches,
  read,
  run,
  setUpProject,
} from './support/project.ts';

const FORMAT_CONFIG = '.oxfmtrc.json';
const WORKFLOW = '.github/workflows/ci.yml';
const EDITED = '{ "printWidth": 77 }\n';

function projectWithEditedFormatConfig(): Project {
  const project = setUpProject('oxfmt,github-ci');
  commitFiles(project, { [FORMAT_CONFIG]: EDITED });
  return project;
}

function deleteFormatConfig(project: Project): void {
  git(project.folder, 'rm', '--quiet', FORMAT_CONFIG);
  commitAll(project);
}

describe('success cases', () => {
  describe('update --force', () => {
    it.each([['--force'], [`--force=${FORMAT_CONFIG}`]])('%s puts the shipped text back over an edit', (flag) => {
      // ARRANGE
      const project = setUpProject('oxfmt,github-ci');
      const shipped = read(project, FORMAT_CONFIG);
      commitFiles(project, { [FORMAT_CONFIG]: EDITED });
      // ACT
      const { status } = run(project, ['update', flag]);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, FORMAT_CONFIG)).toBe(shipped);
    });

    it('with the path of a deleted file brings the file back', () => {
      // ARRANGE
      const project = setUpProject('oxfmt,github-ci');
      const shipped = read(project, FORMAT_CONFIG);
      deleteFormatConfig(project);
      // ACT
      const { status } = run(project, ['update', `--force=${FORMAT_CONFIG}`]);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, FORMAT_CONFIG)).toBe(shipped);
    });
  });

  describe('update --keep', () => {
    it('keeps the edited file, applies the other changes and stays quiet afterwards', () => {
      // ARRANGE
      const project = projectWithEditedFormatConfig();
      commitConfig(project, { baseBranch: 'develop' });
      // ACT
      const { status } = run(project, ['update', `--keep=${FORMAT_CONFIG}`]);
      commitAll(project);
      const check = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, FORMAT_CONFIG)).toBe(EDITED);
      expect(pushBranches(read(project, WORKFLOW))).toEqual(['develop']);
      expect(check.status).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('update on a project with a changed part', () => {
    it('names an edited file, shows its text, exits 1 and applies no other change', () => {
      // ARRANGE
      const project = projectWithEditedFormatConfig();
      commitConfig(project, { baseBranch: 'develop' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.oxfmtrc\.json/);
      expect(stdout).toContain('"printWidth": 77');
      expect(filesIn(project.folder)).toEqual(before);
    });

    it('names a deleted file, exits 1 and does not bring it back', () => {
      // ARRANGE
      const project = setUpProject('oxfmt,github-ci');
      deleteFormatConfig(project);
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.oxfmtrc\.json/);
      expect(has(project, FORMAT_CONFIG)).toBe(false);
    });

    it('refuses to delete an edited file of an integration that the config drops', () => {
      // ARRANGE
      const project = projectWithEditedFormatConfig();
      commitConfig(project, { integrations: ['github-ci'] });
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.oxfmtrc\.json/);
      expect(read(project, FORMAT_CONFIG)).toBe(EDITED);
    });

    it('makes --check exit 1 when a conflict is all there is', () => {
      // ARRANGE
      const project = projectWithEditedFormatConfig();
      // ACT
      const { status, stdout } = run(project, ['update', '--check']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.oxfmtrc\.json/);
    });

    it('stays refused when --force names another path', () => {
      // ARRANGE
      const project = projectWithEditedFormatConfig();
      // ACT
      const { status } = run(project, ['update', `--force=${WORKFLOW}`]);
      // ASSERT
      expect(status).toBe(1);
      expect(read(project, FORMAT_CONFIG)).toBe(EDITED);
    });
  });

  describe('update --keep with a path that hancrafted does not own', () => {
    it('exits 2 and names the path', () => {
      // ARRANGE
      const project = setUpProject('oxfmt,github-ci');
      // ACT
      const { status, stderr } = run(project, ['update', '--keep=README.md']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain('README.md');
    });
  });
});

describe('edge cases', () => {
  describe('what a project may change without a conflict', () => {
    it('leaves a starter file that the project edited, under --force too', () => {
      // ARRANGE
      const project = setUpProject('agent-docs,github-ci');
      const own = 'Our own entry file.\n';
      commitFiles(project, { 'CLAUDE.md': own });
      commitConfig(project, { baseBranch: 'develop' });
      // ACT
      const { status } = run(project, ['update', '--force']);
      // ASSERT
      expect(status).toBe(0);
      expect(pushBranches(read(project, WORKFLOW))).toEqual(['develop']);
      expect(read(project, 'CLAUDE.md')).toBe(own);
    });

    it('accepts text of the project around its block in AGENTS.md', () => {
      // ARRANGE
      const project = setUpProject('agent-docs');
      const extended = `# Our guide\n\n${read(project, 'AGENTS.md')}\nAsk Kim first.\n`;
      commitFiles(project, { 'AGENTS.md': extended });
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, 'AGENTS.md')).toBe(extended);
    });

    it.each([[[]], [['--force']]])('does not add a removed .gitignore line again with %j', (flags) => {
      // ARRANGE
      const project = setUpProject('vitest,github-ci');
      const without = read(project, '.gitignore').replace('coverage/\n', '');
      commitFiles(project, { '.gitignore': without });
      commitConfig(project, { baseBranch: 'develop' });
      // ACT
      const { status } = run(project, ['update', ...flags]);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, '.gitignore')).toBe(without);
      expect(pushBranches(read(project, WORKFLOW))).toEqual(['develop']);
    });
  });
});
