import { describe, expect, it } from 'vitest';
import { commitSkill, evalProject, FAKE_AGENT, outputsOf, SKILL_FILE, type Case } from './support/eval-project.ts';
import { git, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const GREETS: Case = { id: 'GRT01', title: 'the agent greets', assert: [{ type: 'contains', value: 'good morning' }] };
const WARNING = 'uncommitted changes';

describe('success cases', () => {
  it('installs the skill from the last commit by default', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    commitSkill(project.folder, 'second edition');

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outputsOf(project.latestRun())).toEqual([expect.stringContaining('skill=second edition')]);
    expect(outcome.stderr).not.toContain(WARNING);
  });

  it('installs the skill from the commit that --ref names', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    const first = git(project.folder, 'rev-parse', 'HEAD');
    commitSkill(project.folder, 'second edition');

    // ACT
    project.runEval(['--ref', first]);

    // ASSERT
    expect(outputsOf(project.latestRun())).toEqual([expect.stringContaining('skill=first edition')]);
  });

  it('installs the skill that the provider names when it is not the one of the suite', () => {
    // ARRANGE
    const skill = 'farewell';
    const agent = { ...FAKE_AGENT, config: { ...FAKE_AGENT.config, skill } };
    const project = evalProject({ cases: [GREETS], providers: [agent] });
    commitSkill(project.folder, 'the other skill', skill);

    // ACT
    project.runEval();

    // ASSERT
    expect(outputsOf(project.latestRun())).toEqual([expect.stringContaining('skill=the other skill')]);
  });
});

describe('failure cases', () => {
  it('fails when the commit does not hold the skill', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    git(project.folder, 'rm', '--quiet', '-r', 'skills');
    git(project.folder, 'commit', '--quiet', '--message', 'remove the skill');

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([expect.objectContaining({ success: false })]);
  });
});

describe('edge cases', () => {
  it('warns about an uncommitted edit of the skill and tests the committed text', () => {
    // ARRANGE
    const project = evalProject({ cases: [GREETS] });
    writeFiles(project.folder, { [SKILL_FILE]: 'a draft\n' });

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.stderr).toContain(WARNING);
    expect(outcome.stderr).toContain(SKILL_FILE);
    expect(outputsOf(project.latestRun())).toEqual([expect.stringContaining('skill=first edition')]);
  });
});
