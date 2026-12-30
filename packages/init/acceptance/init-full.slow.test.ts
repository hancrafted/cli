import { describe, expect, it } from 'vitest';
import { git } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { filesIn, read, repository, run, scriptsOf, toolCalls } from './support/project.ts';

const ONE_FILE_OF_EACH_INTEGRATION = [
  '.archgate/adrs/HCODE-003-comments.md',
  '.claude/rules/hcode-003-comments.md',
  '.oxlintrc.json',
  '.oxfmtrc.json',
  'vitest.config.ts',
  'knip.json',
  '.fallowrc.json',
  'docs/agents/issue-tracker.md',
  'AGENTS.md',
  '.claude/settings.json',
  '.husky/pre-commit',
  'skills-lock.json',
  '.github/workflows/ci.yml',
  '.github/workflows/nightly.yml',
  '.github/workflows/security.yml',
  '.github/dependabot.yml',
];

describe('success cases', () => {
  describe('init --yes', () => {
    it('sets up every integration without a question, installs the git hooks and the skills', () => {
      // ARRANGE
      const project = repository();
      // ACT
      const { status } = run(project, ['init', '--yes']);
      // ASSERT
      expect(status).toBe(0);
      expect(Object.keys(filesIn(project.folder))).toEqual(expect.arrayContaining(ONE_FILE_OF_EACH_INTEGRATION));
      expect(scriptsOf(project)).toMatchObject({ verify: 'hancrafted verify all' });
      expect(git(project.folder, 'config', 'core.hooksPath')).toBe('.husky/_');
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^npx .*skills@/));
    });
  });
});

describe('failure cases', () => {
  describe('init when the skills cannot be installed', () => {
    it('exits 3 and leaves the project as it was', () => {
      // ARRANGE
      const project = repository({ 'package.json': '{ "name": "mine" }\n' });
      const before = filesIn(project.folder);
      // ACT
      const { status } = run(project, ['init', '--integrations=skills'], { STAND_IN_FAILS: 'npx' });
      // ASSERT
      expect(toolCalls(project)).toContainEqual(expect.stringMatching(/^npx .*skills@/));
      expect(status).toBe(3);
      expect(filesIn(project.folder)).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('init --yes with an agent guide of the project', () => {
    it('adds its part to AGENTS.md and keeps the text that was there', () => {
      // ARRANGE
      const own = '# Our guide\n\nAsk Kim first.\n';
      const project = repository({ 'AGENTS.md': own });
      // ACT
      const { status } = run(project, ['init', '--yes']);
      // ASSERT
      expect(status).toBe(0);
      expect(read(project, 'AGENTS.md')).toContain('Ask Kim first.');
      expect(read(project, 'AGENTS.md').length).toBeGreaterThan(own.length);
    });
  });
});
