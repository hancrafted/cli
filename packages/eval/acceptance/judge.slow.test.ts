import { describe, expect, it } from 'vitest';
import {
  evalProject,
  everythingPrinted,
  reportedResults,
  type Case,
  type SuiteDescription,
} from './support/eval-project.ts';
import { OPT_IN } from './support/offline-run.ts';
import { judgeVerdict, standIn, whenAskedFor } from './support/stand-ins.ts';

const RUBRIC = 'The reply is friendly';
const FRIENDLY: Case = {
  id: 'GRT01',
  title: 'the agent is friendly',
  message: 'good morning',
  assert: [{ type: 'llm-rubric', value: RUBRIC }],
};
const RUDE: Case = { ...FRIENDLY, id: 'GRT02', title: 'the agent is rude', message: 'go away' };
const PUZZLING: Case = { ...FRIENDLY, id: 'GRT03', title: 'the agent is puzzling', message: 'please crash' };
const MODEL = 'judge-model-1';
const JUDGED: SuiteDescription = { cases: [FRIENDLY], judge: { model: MODEL } };
const ACCEPTS = judgeVerdict(true, 'accepted');
const REJECTS = judgeVerdict(false, 'rejected');

describe('success cases', () => {
  it('gives the judge its model, the rubric and the reply, and the judge decides each case', () => {
    // ARRANGE
    const judge = standIn(
      [whenAskedFor('msg=good morning', ACCEPTS), whenAskedFor('msg=please crash', `${ACCEPTS}\nexit 3`), REJECTS].join(
        '\n',
      ),
    );
    const project = evalProject({ ...JUDGED, cases: [FRIENDLY, RUDE, PUZZLING] });

    // ACT
    const outcome = project.runEval([], { agents: { claude: judge.program } });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).not.toBe(0);
    const results = reportedResults(project.latestRun().report).filter(({ grader }) => grader === 'llm-rubric');
    expect(results).toEqual([
      expect.objectContaining({ title: FRIENDLY.title, passed: '1/1' }),
      expect.objectContaining({ title: RUDE.title, passed: '0/1' }),
      expect.objectContaining({ title: PUZZLING.title, passed: '0/1' }),
    ]);
    const calls = judge.calls();
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect(call.arguments).toContain(MODEL);
      expect(call.arguments).toContainEqual(expect.stringContaining(RUBRIC));
    }
  });

  it('lets Copilot judge when the run chooses it', () => {
    // ARRANGE
    const copilot = standIn(ACCEPTS);
    const claude = standIn(REJECTS);
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval([], {
      agents: { judge: 'copilot', copilot: copilot.program, claude: claude.program },
    });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
    expect(copilot.calls()).toHaveLength(1);
    expect(claude.calls()).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails the case and starts no real agent when nobody opted in to a real judge', () => {
    // ARRANGE
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([
      expect.objectContaining({ success: false, error: expect.stringContaining(OPT_IN) }),
    ]);
    expect(project.startedRealAgents()).toEqual([]);
  });
});

describe('edge cases', () => {
  it('asks the judge again for a stored reply', () => {
    // ARRANGE
    const strict = standIn(REJECTS);
    const project = evalProject(JUDGED);
    const scored = project.runEval([], { agents: { claude: standIn(ACCEPTS).program } });
    expect(scored.status, everythingPrinted(scored)).toBe(0);

    // ACT
    const regraded = project.runEval(['--regrade'], { agents: { claude: strict.program } });

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(strict.calls()).toHaveLength(1);
    expect(reportedResults(project.latestRun().report)).toContainEqual(
      expect.objectContaining({ title: FRIENDLY.title, grader: 'llm-rubric', passed: '0/1' }),
    );
  });
});
