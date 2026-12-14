import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { cliRunner } from '../testing/host-ports.ts';

const PROJECT = 'fake-cli';
const evalFolder = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({
  node: process.execPath,
  main: path.resolve(evalFolder, '../cli/src/main.ts'),
});

const exportRun = (...args: string[]) =>
  hancrafted(['eval', 'export', ...args], { cwd: evalFolder, variables: { PATH: '/usr/bin:/bin' } });

const storedRunId = '0e0e0e0e';
const storedRun = path.join(evalFolder, 'evals/skills', PROJECT, 'results', `2026-01-01T00-00-00Z-${storedRunId}`);
afterAll(() => rmSync(storedRun, { recursive: true, force: true }));

describe('success cases', () => {
  it('exports a stored run with no spans without reaching Phoenix, naming the run and the project', async () => {
    // ARRANGE
    mkdirSync(storedRun, { recursive: true });
    writeFileSync(path.join(storedRun, 'traces.json'), JSON.stringify({ runId: storedRunId, spans: [] }));
    const expected = `0 spans of run ${storedRunId} sent to Phoenix project "${PROJECT}"`;

    // ACT
    const exported = await exportRun(PROJECT, storedRunId);

    // ASSERT
    expect(exported.code, exported.stderr).toBe(0);
    expect(exported.stdout).toContain(expected);
  });
});

describe('failure cases', () => {
  it('refuses a run the skill has no results folder for, naming the run', async () => {
    // ARRANGE
    const missingRun = 'ffffffff';

    // ACT
    const exported = await exportRun(PROJECT, missingRun);

    // ASSERT
    expect(exported.code).not.toBe(0);
    expect(exported.stderr).toContain(`no results folder for run ${missingRun}`);
  });
});

describe('edge cases', () => {
  it('refuses a skill with no runs when no run is named, naming its results folder', async () => {
    // ARRANGE
    const skill = 'no-such-skill';

    // ACT
    const exported = await exportRun(skill);

    // ASSERT
    expect(exported.code).not.toBe(0);
    expect(exported.stderr).toContain(`no runs in ${path.join(evalFolder, 'evals/skills', skill, 'results')}`);
  });
});
