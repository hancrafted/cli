import { describe, expect, it } from 'vitest';
import {
  CLAUDE_AGENT,
  evalProject,
  everythingPrinted,
  outputsOf,
  reportedResults,
  type Case,
} from './support/eval-project.ts';
import { codeGrader, graderThatSays, numberedClaude } from './support/stand-ins.ts';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const GRADER = 'is-polite';
const LENIENT = graderThatSays(GRADER, true, 'lenient');
const STRICT = graderThatSays(GRADER, false, 'strict');
const POLITE: Case = { id: 'GRT01', title: 'the agent is polite', assert: [codeGrader(GRADER)] };

describe('success cases', () => {
  it('scores each stored reply once with the changed grader and calls no agent', () => {
    // ARRANGE
    const agent = numberedClaude();
    const agents = { claude: agent.program };
    const replies = ['reply number 1', 'reply number 2', 'reply number 3'];
    const project = evalProject({ cases: [POLITE], providers: [CLAUDE_AGENT], files: LENIENT, repeat: 3 });
    const scored = project.runEval([], { agents });
    expect(scored.status, everythingPrinted(scored)).toBe(0);
    const original = project.latestRun();
    writeFiles(project.suiteFolder, STRICT);

    // ACT
    const regraded = project.runEval(['--regrade'], { agents });

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(agent.calls()).toHaveLength(replies.length);
    const run = project.latestRun();
    expect(run.name).not.toBe(original.name);
    expect(outputsOf(run)).toHaveLength(replies.length);
    expect(new Set(outputsOf(run))).toEqual(new Set(replies));
    expect(run.rows[0]?.response?.metadata).toMatchObject({ regradedFrom: original.name });
    expect(reportedResults(run.report)).toContainEqual(
      expect.objectContaining({ title: POLITE.title, passed: '0/3', atLeastOnce: 'pass@3 no' }),
    );
  });
});

describe('failure cases', () => {
  it('fails a case that the stored run does not hold and calls no agent for it', () => {
    // ARRANGE
    const agent = numberedClaude();
    const agents = { claude: agent.program };
    const added: Case = { ...POLITE, id: 'GRT02', title: 'the agent is brief' };
    const project = evalProject({ cases: [POLITE, added], providers: [CLAUDE_AGENT], files: LENIENT });
    project.runEval(['--filter-metadata', `id=${POLITE.id}`], { agents });

    // ACT
    const regraded = project.runEval(['--regrade'], { agents });

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(agent.calls()).toHaveLength(1);
    const results = reportedResults(project.latestRun().report);
    expect(results).toContainEqual(expect.objectContaining({ title: POLITE.title, passed: '1/1' }));
    expect(results).toContainEqual(expect.objectContaining({ title: added.title, passed: '0/1' }));
  });
});

describe('edge cases', () => {
  it('keeps the failure of an agent, also for a grader that accepts everything', () => {
    // ARRANGE
    const project = evalProject({ cases: [POLITE], providers: [CLAUDE_AGENT], files: LENIENT });
    const agents = { claude: '/usr/bin/false' };
    project.runEval([], { agents });

    // ACT
    const regraded = project.runEval(['--regrade'], { agents });

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(project.runNames()).toHaveLength(2);
    expect(project.latestRun().rows).toEqual([expect.objectContaining({ success: false })]);
  });
});
