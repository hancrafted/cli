import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const PROJECT = 'fake-cli';
const repoRoot = path.resolve(import.meta.dirname, '../../..');

const exportRun = (...args: string[]) =>
  spawnSync('node', ['evals/harness/phoenix/export.ts', ...args], { cwd: repoRoot, encoding: 'utf8' });

const storedRunId = '0e0e0e0e';
const storedRun = path.join(repoRoot, 'evals/skills', PROJECT, 'results', `2026-01-01T00-00-00Z-${storedRunId}`);
afterAll(() => rmSync(storedRun, { recursive: true, force: true }));

describe('success cases', () => {
  it('exports a stored run with no spans without reaching Phoenix, naming the run and the project', () => {
    // ARRANGE
    mkdirSync(storedRun, { recursive: true });
    writeFileSync(path.join(storedRun, 'traces.json'), JSON.stringify({ runId: storedRunId, spans: [] }));
    const expected = `0 spans of run ${storedRunId} sent to Phoenix project "${PROJECT}"`;

    // ACT
    const exported = exportRun(PROJECT, storedRunId);

    // ASSERT
    expect(exported.status, exported.stderr).toBe(0);
    expect(exported.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('refuses a run the skill has no results folder for, naming the run', () => {
    // ARRANGE
    const missingRun = 'ffffffff';

    // ACT
    const exported = exportRun(PROJECT, missingRun);

    // ASSERT
    expect(exported.status).not.toBe(0);
    expect(exported.stderr).toContain(`no results folder for run ${missingRun}`);
  });
});

describe('edge cases', () => {
  it('refuses a skill with no runs when no run is named, naming its results folder', () => {
    // ARRANGE
    const skill = 'no-such-skill';

    // ACT
    const exported = exportRun(skill);

    // ASSERT
    expect(exported.status).not.toBe(0);
    expect(exported.stderr).toContain(`no runs in ${path.join(repoRoot, 'evals/skills', skill, 'results')}`);
  });
});
