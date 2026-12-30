import { describe, expect, it } from 'vitest';
import {
  evalProject,
  everythingPrinted,
  judgeVerdict,
  linesOfCase,
  standInProgram,
  type Case,
  type SuiteDescription,
} from './support/eval-project.ts';

const RUBRIC = 'The reply is friendly';
const FRIENDLY: Case = {
  id: 'GRT01',
  title: 'the agent is friendly',
  message: 'good morning',
  assert: [{ type: 'llm-rubric', value: RUBRIC }],
};
const RUDE: Case = { ...FRIENDLY, id: 'GRT02', title: 'the agent is rude', message: 'go away' };
const MODEL = 'judge-model-1';
const JUDGED: SuiteDescription = { cases: [FRIENDLY], judge: { model: MODEL } };

const judgeThatAccepts = (...parts: readonly string[]): string =>
  standInProgram(
    [
      ...parts.map((part) => `case "$*" in *'${part}'*) ;; *) ${judgeVerdict(false, 'missing')}; exit 0 ;; esac`),
      judgeVerdict(true, 'accepted'),
    ].join('\n'),
  );

describe('success cases', () => {
  it('gives the judge the rubric and the reply, and the judge decides each case', () => {
    // ARRANGE
    const judge = judgeThatAccepts(RUBRIC, 'msg=good morning');
    const project = evalProject({ ...JUDGED, cases: [FRIENDLY, RUDE] });

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: judge });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).not.toBe(0);
    const { report } = project.latestRun();
    expect(linesOfCase(report, FRIENDLY.title)).toContainEqual(expect.stringMatching(/llm-rubric.*pass@1 yes/));
    expect(linesOfCase(report, RUDE.title)).toContainEqual(expect.stringMatching(/llm-rubric.*pass@1 no/));
  });

  it('asks the judge for the model that the suite names', () => {
    // ARRANGE
    const judge = judgeThatAccepts(`--model ${MODEL}`);
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: judge });

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
  });
});

describe('failure cases', () => {
  it('fails the case when the judge exits with an error, whatever it printed', () => {
    // ARRANGE
    const judge = standInProgram(`${judgeVerdict(true, 'accepted')}\nexit 3`);
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval([], { EVALS_CLAUDE_BIN: judge });

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([expect.objectContaining({ success: false })]);
  });

  it('fails the case and starts no real agent when nobody opted in to a real judge', () => {
    // ARRANGE
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval();

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(project.latestRun().rows).toEqual([expect.objectContaining({ success: false })]);
    expect(project.startedRealAgents()).toEqual([]);
  });
});

describe('edge cases', () => {
  it('lets Copilot judge when the run chooses it', () => {
    // ARRANGE
    const environment = {
      EVALS_JUDGE_AGENT: 'copilot',
      EVALS_COPILOT_BIN: judgeThatAccepts(RUBRIC, 'msg=good morning'),
      EVALS_CLAUDE_BIN: standInProgram(judgeVerdict(false, 'the wrong judge')),
    };
    const project = evalProject(JUDGED);

    // ACT
    const outcome = project.runEval([], environment);

    // ASSERT
    expect(outcome.status, everythingPrinted(outcome)).toBe(0);
  });

  it('asks the judge again for a stored reply', () => {
    // ARRANGE
    const project = evalProject(JUDGED);
    const scored = project.runEval([], { EVALS_CLAUDE_BIN: standInProgram(judgeVerdict(true, 'accepted')) });
    expect(scored.status, everythingPrinted(scored)).toBe(0);

    // ACT
    const regraded = project.runEval(['--regrade'], {
      EVALS_CLAUDE_BIN: standInProgram(judgeVerdict(false, 'rejected')),
    });

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(linesOfCase(project.latestRun().report, FRIENDLY.title)).toContainEqual(
      expect.stringMatching(/llm-rubric.*pass@1 no/),
    );
  });
});
