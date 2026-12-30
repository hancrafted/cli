import { describe, expect, it } from 'vitest';
import { evalProject, SUITE, type SuiteDescription } from './support/eval-project.ts';
import { temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const OFFLINE: SuiteDescription = { cases: [] };
const OLDER = '2026-01-01T08-00-00Z-aaaaaaaa';
const NEWER = '2026-01-02T08-00-00Z-bbbbbbbb';
const UNFINISHED = '2026-01-03T08-00-00Z-cccccccc';
const NO_ROWS = JSON.stringify({ results: { results: [] } });
const NO_SPANS = JSON.stringify({ spans: [] });

function projectWithRuns() {
  const project = evalProject(OFFLINE, { promptfoo: false });
  writeFiles(project.suiteFolder, {
    [`results/${OLDER}/promptfoo.json`]: NO_ROWS,
    [`results/${OLDER}/traces.json`]: NO_SPANS,
    [`results/${NEWER}/promptfoo.json`]: NO_ROWS,
    [`results/${NEWER}/traces.json`]: NO_SPANS,
    [`results/${UNFINISHED}/traces.json`]: NO_SPANS,
  });
  return project;
}

describe('success cases', () => {
  it('exports the newest finished run and names the run, its span count and the project', () => {
    // ARRANGE
    const project = projectWithRuns();

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE]);

    // ASSERT
    expect(outcome).toMatchObject({ status: 0, stderr: '' });
    expect(outcome.stdout).toMatch(/\b0 spans\b/);
    expect(outcome.stdout).toContain('bbbbbbbb');
    expect(outcome.stdout).toContain(`"${SUITE}"`);
  });

  it.each([{ run: 'aaaaaaaa' }, { run: OLDER }])('exports the run that $run names', ({ run }) => {
    // ARRANGE
    const project = projectWithRuns();

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE, run]);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('aaaaaaaa');
  });
});

describe('failure cases', () => {
  it('names a run that is not stored', () => {
    // ARRANGE
    const project = projectWithRuns();

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE, 'ffffffff']);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('ffffffff');
  });

  it('names a run that stored no traces', () => {
    // ARRANGE
    const project = evalProject(OFFLINE, { promptfoo: false });
    writeFiles(project.suiteFolder, { [`results/${OLDER}/promptfoo.json`]: NO_ROWS });

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE]);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain('aaaaaaaa');
    expect(outcome.stderr).toContain('traces.json');
  });

  it('refuses a suite without a finished run', () => {
    // ARRANGE
    const project = evalProject(OFFLINE, { promptfoo: false });

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE]);

    // ASSERT
    expect(outcome.status).not.toBe(0);
    expect(outcome.stderr).toContain(SUITE);
  });
});

describe('edge cases', () => {
  it('exports from the project that --repo names', () => {
    // ARRANGE
    const project = projectWithRuns();
    const elsewhere = temporaryFolder();

    // ACT
    const outcome = project.runEvalCommand(['export', SUITE, '--repo', project.folder], {}, elsewhere);

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('bbbbbbbb');
  });
});
