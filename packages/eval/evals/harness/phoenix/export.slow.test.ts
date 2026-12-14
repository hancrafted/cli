import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cliRunner } from '../testing/host-ports.ts';

const PROJECT = 'fake-cli';
const evalFolder = path.resolve(import.meta.dirname, '../../..');
const hancrafted = cliRunner({
  node: process.execPath,
  main: path.resolve(evalFolder, '../cli/src/main.ts'),
});

const exportRun = (...args: string[]) =>
  hancrafted(['eval', 'export', ...args], { cwd: evalFolder, variables: { PATH: '/usr/bin:/bin' } });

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
