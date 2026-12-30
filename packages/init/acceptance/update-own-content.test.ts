import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  commitAll,
  commitConfig,
  commitFiles,
  filesIn,
  has,
  jsonOf,
  type Project,
  read,
  repository,
  run,
  scriptsOf,
  setUpProject,
  toolCalls,
} from './support/project.ts';

const WORKFLOW = '.github/workflows/ci.yml';

function editScript(project: Project): void {
  const scripts = { ...scriptsOf(project), format: 'node our-format.js' };
  commitFiles(project, {
    'package.json': `${JSON.stringify({ ...jsonOf(project, 'package.json'), scripts }, null, 2)}\n`,
  });
}

function editBlock(project: Project): void {
  const [start, ...rest] = read(project, 'AGENTS.md').split('\n');
  commitFiles(project, { 'AGENTS.md': [start, '', 'Our own rule.', ...rest].join('\n') });
}

describe('success cases', () => {
  describe('update after the config drops an integration', () => {
    it('leaves the files of the project that stand beside the deleted one', () => {
      // ARRANGE
      const ownWorkflow = '.github/workflows/own.yml';
      const project = setUpProject('oxfmt,github-ci');
      commitFiles(project, { [ownWorkflow]: 'on: push\n' });
      commitConfig(project, { integrations: ['oxfmt'] });
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(has(project, WORKFLOW)).toBe(false);
      expect(read(project, ownWorkflow)).toBe('on: push\n');
    });

    it('leaves a file that the project kept', () => {
      // ARRANGE
      const kept = '.oxfmtrc.json';
      const own = '{ "printWidth": 77 }\n';
      const project = repository({ [kept]: own });
      run(project, ['init', '--integrations=oxfmt,github-ci', `--keep=${kept}`]);
      commitConfig(project, { integrations: ['github-ci'] });
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(scriptsOf(project)).not.toHaveProperty('format');
      expect(read(project, kept)).toBe(own);
    });
  });
});

describe('failure cases', () => {
  describe('update on a file that hancrafted and the project share', () => {
    it.each([
      ['script in package.json', editScript, /conflict.*package\.json.*format/],
      ['block in AGENTS.md', editBlock, /conflict.*AGENTS\.md/],
    ] as const)('refuses an edited %s, names it and changes nothing', (_name, edit, conflict) => {
      // ARRANGE
      const project = setUpProject('oxfmt,agent-docs');
      edit(project);
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(conflict);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update on a skill folder that the project edited', () => {
    it.each([['skills'], ['oxfmt']])('refuses, names the folder and changes nothing when %s is chosen', (chosen) => {
      // ARRANGE
      const project = setUpProject('skills');
      commitFiles(project, { '.agents/skills/drive/mine.md': 'mine\n' });
      commitConfig(project, { integrations: [chosen] });
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(1);
      expect(stdout).toMatch(/conflict.*\.agents\/skills\/drive/);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('update in a folder that is not a git repository', () => {
    it('refuses before it runs a command, because it could not put the files back', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      commitConfig(project, { integrations: ['knip'] });
      rmSync(join(project.folder, '.git'), { recursive: true });
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['update'], { STAND_IN_FAILS: 'npm' });
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('git');
      expect(toolCalls(project)).toEqual([]);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('update after a setup without access to GitHub', () => {
    it('creates the labels that are still missing', () => {
      // ARRANGE
      const project = repository();
      run(project, ['init', '--integrations=agent-docs'], { STAND_IN_FAILS: 'gh' });
      commitAll(project);
      const callsBefore = toolCalls(project).length;
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(status).toBe(0);
      expect(toolCalls(project).slice(callsBefore)).toContainEqual(
        expect.stringMatching(/^gh label create needs-triage /),
      );
    });
  });

  describe('update in a folder below the root of the repository', () => {
    it('switches the hooks on again when git no longer runs them', () => {
      // ARRANGE
      const root = repository({ 'app/index.js': 'run();\n' });
      const project = { ...root, folder: join(root.folder, 'app') };
      run(project, ['init', '--integrations=husky']);
      commitAll(project);
      const callsBefore = toolCalls(project).length;
      const hooks = git(root.folder, 'config', '--default', '', 'core.hooksPath');
      // ACT
      const { status } = run(project, ['update']);
      // ASSERT
      expect(hooks).toBe('');
      expect(status).toBe(0);
      expect(toolCalls(project).slice(callsBefore)).toContain('npm run prepare');
    });
  });
});
