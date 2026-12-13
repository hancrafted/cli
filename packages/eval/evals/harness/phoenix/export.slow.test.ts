import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PROJECT = 'fake-cli';
const repoRoot = path.resolve(import.meta.dirname, '../../..');

const exportRun = (...args: string[]) =>
  spawnSync('node', ['evals/harness/phoenix/export.ts', ...args], { cwd: repoRoot, encoding: 'utf8' });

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
