import { describe, expect, it } from 'vitest';
import { git } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  commitConfig,
  emptyFolder,
  filesIn,
  type Project,
  repository,
  run,
  setUpProject,
  toolCalls,
} from './support/project.ts';

const FAILING_INSTALL = { STAND_IN_FAILS: 'npm' };
const INTERRUPTED_INSTALL = { STAND_IN_INTERRUPTS: 'npm' };

function projectWithDueInstall(): Project {
  const project = setUpProject('oxfmt');
  commitConfig(project, { integrations: ['knip'] });
  return project;
}

const uncommitted = ({ folder }: Project): string => git(folder, 'status', '--porcelain');

describe('failure cases', () => {
  describe('update when a command fails', () => {
    it('exits 3, names the command and puts every file back', () => {
      // ARRANGE
      const project = projectWithDueInstall();
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update'], FAILING_INSTALL);
      // ASSERT
      expect(status).toBe(3);
      expect(stderr).toContain('npm install');
      expect(toolCalls(project)).not.toEqual([]);
      expect(filesIn(project.folder)).toEqual(before);
      expect(uncommitted(project)).toBe('');
    });
  });

  describe('init when a command fails', () => {
    it('exits 3, names the command and puts every file back', () => {
      // ARRANGE
      const project = repository({ 'package.json': '{ "name": "mine" }\n', '.gitignore': 'secret/\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--integrations=oxfmt'], FAILING_INSTALL);
      // ASSERT
      expect(status).toBe(3);
      expect(stderr).toContain('npm install');
      expect(filesIn(project.folder)).toEqual(before);
      expect(uncommitted(project)).toBe('');
    });
  });
});

describe('edge cases', () => {
  describe('a run that Ctrl+C stops', () => {
    it('makes update exit 130 and puts every file back', () => {
      // ARRANGE
      const project = projectWithDueInstall();
      const before = filesIn(project.folder);
      // ACT
      const { status } = run(project, ['update'], INTERRUPTED_INSTALL);
      // ASSERT
      expect(status).toBe(130);
      expect(filesIn(project.folder)).toEqual(before);
    });

    it('makes init exit 130 and leaves an empty folder empty', () => {
      // ARRANGE
      const project = emptyFolder();
      // ACT
      const { status } = run(project, ['init', '--integrations=oxfmt'], INTERRUPTED_INSTALL);
      // ASSERT
      expect(status).toBe(130);
      expect(toolCalls(project)).not.toEqual([]);
      expect(filesIn(project.folder)).toEqual({});
    });
  });
});
