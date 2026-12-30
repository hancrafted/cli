import { describe, expect, it } from 'vitest';
import { git } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import {
  emptyFolder,
  filesIn,
  has,
  MANIFEST_FILE,
  pushBranches,
  read,
  repository,
  run,
  runHook,
  scriptsOf,
  setUpProject,
  toolCalls,
} from './support/project.ts';

describe('success cases', () => {
  describe('init --integrations', () => {
    it('sets up an empty repository with the parts of the chosen integrations and no others', () => {
      // ARRANGE
      const project = repository();
      // ACT
      const { status } = run(project, ['init', '--integrations=oxfmt,github-ci']);
      // ASSERT
      expect(status).toBe(0);
      expect(has(project, '.oxfmtrc.json')).toBe(true);
      expect(has(project, '.github/workflows/ci.yml')).toBe(true);
      expect(has(project, MANIFEST_FILE)).toBe(true);
      expect(scriptsOf(project)).toMatchObject({ format: 'oxfmt .' });
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^npm install --save-dev .*\boxfmt\b/));
      expect(has(project, '.oxlintrc.json')).toBe(false);
      expect(has(project, '.github/workflows/nightly.yml')).toBe(false);
    });

    it('starts a git repository in an empty folder that has none', () => {
      // ARRANGE
      const project = emptyFolder();
      // ACT
      const { status } = run(project, ['init', '--integrations=oxfmt']);
      // ASSERT
      expect(status).toBe(0);
      expect(git(project.folder, 'rev-parse', '--show-toplevel')).toBe(project.folder);
    });

    it('writes a CI workflow for the branch that origin names as its default', () => {
      // ARRANGE
      const project = repository();
      const branch = 'trunk';
      git(project.folder, 'remote', 'add', 'origin', 'https://github.com/example/project.git');
      git(project.folder, 'symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${branch}`);
      // ACT
      run(project, ['init', '--integrations=github-ci']);
      // ASSERT
      expect(pushBranches(read(project, '.github/workflows/ci.yml'))).toEqual([branch]);
    });

    it('creates the tracker labels that GitHub lacks and leaves the present ones', () => {
      // ARRANGE
      const project = repository();
      // ACT
      run(project, ['init', '--integrations=agent-docs'], { STAND_IN_LABELS: 'needs-triage\n' });
      // ASSERT
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^gh label create needs-info /));
      expect(toolCalls(project)).not.toContainEqual(expect.stringMatching(/^gh label create needs-triage /));
    });
  });

  describe('the git hooks init writes', () => {
    it.each([
      ['pre-commit', 'hancrafted verify commit'],
      ['pre-push', 'hancrafted verify push'],
    ])('let %s pass when %s passes, and stop it when it fails', (hook, command) => {
      // ARRANGE
      const project = setUpProject('husky,verify');
      // ACT
      const passing = runHook(project, hook);
      const failing = runHook(project, hook, { STAND_IN_FAILS: 'hancrafted' });
      // ASSERT
      expect(passing).toBe(0);
      expect(failing).toBe(1);
      expect(toolCalls(project)).toContainEqual(expect.stringContaining(command));
    });
  });

  describe('--help', () => {
    it.each([['init'], ['update']])('of %s names the options, exits 0 and writes nothing', (command) => {
      // ARRANGE
      const project = repository();
      // ACT
      const { status, stdout } = run(project, [command, '--help']);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toContain('--keep');
      expect(filesIn(project.folder)).toEqual({});
    });
  });

  describe('init --dry-run and --check', () => {
    it.each([['--dry-run'], ['--check']])('%s names the planned files and changes nothing', (flag) => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status, stdout } = run(project, ['init', '--integrations=oxfmt', flag]);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toContain('.oxfmtrc.json');
      expect(filesIn(project.folder)).toEqual(before);
      expect(toolCalls(project)).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('a second init', () => {
    it('refuses a project that is set up, points to update and changes nothing', () => {
      // ARRANGE
      const project = setUpProject('oxfmt');
      const before = filesIn(project.folder);
      // ACT
      const { status, stderr } = run(project, ['init', '--yes']);
      // ASSERT
      expect(status).toBe(1);
      expect(stderr).toContain('hancrafted update');
      expect(filesIn(project.folder)).toEqual(before);
    });
  });

  describe('init with arguments it cannot use', () => {
    it.each([[['--nope']], [['--integrations=nope']], [['--check', '--dry-run']], [['render']]])(
      'exits 2 and writes nothing for %j',
      (args) => {
        // ARRANGE
        const project = repository();
        // ACT
        const { status, stderr } = run(project, ['init', ...args]);
        // ASSERT
        expect(status).toBe(2);
        expect(stderr).toContain('usage');
        expect(filesIn(project.folder)).toEqual({});
      },
    );

    it('exits 2 and names --yes when no terminal can answer the setup questions', () => {
      // ARRANGE
      const project = repository();
      // ACT
      const { status, stderr } = run(project, ['init']);
      // ASSERT
      expect(status).toBe(2);
      expect(stderr).toContain('--yes');
      expect(filesIn(project.folder)).toEqual({});
    });
  });
});

describe('edge cases', () => {
  describe('init --check', () => {
    it('previews on a tree with uncommitted changes', () => {
      // ARRANGE
      const project = repository({ 'README.md': 'mine\n' });
      git(project.folder, 'rm', '--quiet', '--cached', 'README.md');
      // ACT
      const { status, stdout } = run(project, ['init', '--integrations=oxfmt', '--check']);
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toContain('.oxfmtrc.json');
    });
  });

  describe('init without access to GitHub', () => {
    it('finishes the setup and names the labels that are left to create', () => {
      // ARRANGE
      const project = repository();
      // ACT
      const { status, stdout } = run(project, ['init', '--integrations=agent-docs'], { STAND_IN_FAILS: 'gh' });
      // ASSERT
      expect(status).toBe(0);
      expect(stdout).toContain('needs-triage');
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^gh /));
      expect(has(project, 'docs/agents/triage-labels.md')).toBe(true);
    });
  });
});
