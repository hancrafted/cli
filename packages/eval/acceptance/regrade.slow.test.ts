import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLAUDE_AGENT,
  codeGrader,
  evalProject,
  everythingPrinted,
  graderFile,
  linesOfCase,
  outputsOf,
  standInProgram,
  type Case,
} from './support/eval-project.ts';
import { temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const LENIENT = graderFile('is-polite', "return { pass: true, score: 1, reason: 'lenient' };");
const STRICT = graderFile('is-polite', "return { pass: false, score: 0, reason: 'strict' };");
const POLITE: Case = { id: 'GRT01', title: 'the agent is polite', assert: [codeGrader('is-polite')] };

const linesOf = (path: string): string[] =>
  existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean) : [];

function countingAgent(): { program: string; calls: () => number } {
  const log = join(temporaryFolder(), 'calls');
  const reply = `number=$(mktemp -u XXXXXXXX)\necho "$number" >> '${log}'`;
  const stream = `printf '{"type":"result","is_error":false,"result":"reply %s"}\\n' "$number"`;
  return { program: standInProgram(`${reply}\n${stream}`), calls: () => linesOf(log).length };
}

describe('success cases', () => {
  it('scores the stored replies with the changed grader and calls no agent', () => {
    // ARRANGE
    const agent = countingAgent();
    const project = evalProject({ cases: [POLITE], providers: [CLAUDE_AGENT], files: LENIENT });
    const environment = { EVALS_CLAUDE_BIN: agent.program };
    const scored = project.runEval([], environment);
    expect(scored.status, everythingPrinted(scored)).toBe(0);
    const original = project.latestRun();
    writeFiles(project.suiteFolder, STRICT);

    // ACT
    const regraded = project.runEval(['--regrade'], environment);

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(agent.calls()).toBe(1);
    const run = project.latestRun();
    expect(run.name).not.toBe(original.name);
    expect(outputsOf(run)).toEqual(outputsOf(original));
    expect(run.rows[0]?.response?.metadata).toMatchObject({ regradedFrom: original.name });
    expect(linesOfCase(run.report, POLITE.title)).toContainEqual(expect.stringContaining('pass@1 no'));
  });
});

describe('failure cases', () => {
  it('fails a case that the stored run does not hold and calls no agent for it', () => {
    // ARRANGE
    const agent = countingAgent();
    const added: Case = { ...POLITE, id: 'GRT02', title: 'the agent is brief' };
    const project = evalProject({ cases: [POLITE, added], providers: [CLAUDE_AGENT], files: LENIENT });
    const environment = { EVALS_CLAUDE_BIN: agent.program };
    project.runEval(['--filter-metadata', `id=${POLITE.id}`], environment);

    // ACT
    const regraded = project.runEval(['--regrade'], environment);

    // ASSERT
    expect(regraded.status).not.toBe(0);
    expect(agent.calls()).toBe(1);
    const { report } = project.latestRun();
    expect(linesOfCase(report, POLITE.title)).toContainEqual(expect.stringContaining('pass@1 yes'));
    expect(linesOfCase(report, added.title)).toContainEqual(expect.stringContaining('pass@1 no'));
  });
});

describe('edge cases', () => {
  it('scores each repeat on its own stored reply', () => {
    // ARRANGE
    const agent = countingAgent();
    const project = evalProject({ cases: [POLITE], providers: [CLAUDE_AGENT], files: LENIENT, repeat: 3 });
    const environment = { EVALS_CLAUDE_BIN: agent.program };
    project.runEval([], environment);
    const original = outputsOf(project.latestRun());

    // ACT
    project.runEval(['--regrade'], environment);

    // ASSERT
    const regraded = outputsOf(project.latestRun());
    expect(new Set(original).size).toBe(3);
    expect(regraded).toHaveLength(3);
    expect(new Set(regraded)).toEqual(new Set(original));
    expect(project.runNames()).toHaveLength(2);
  });
});
