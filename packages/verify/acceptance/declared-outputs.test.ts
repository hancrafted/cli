import { readFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { projectOnBranch, verify } from './support/stand-in-project.ts';

const bundling = (script: string) => ({
  extraChecks: [
    {
      name: 'bundle',
      command: 'sh',
      args: ['-c', `echo x >> attempts.txt; ${script}`],
      plans: ['unit'],
      outputs: ['bundle.js'],
    },
  ],
});

const attempts = (folder: string): string[] => readFileSync(join(folder, 'attempts.txt'), 'utf8').trim().split('\n');

describe('success cases', () => {
  it('accepts a check that writes the file it declares', () => {
    // ARRANGE
    const project = projectOnBranch(bundling('echo done > bundle.js'));

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(attempts(project.folder)).toHaveLength(1);
  });
});

describe('failure cases', () => {
  it('fails and names the file when a check exits with 0 and never writes it', () => {
    // ARRANGE
    const project = projectOnBranch(bundling('exit 0'));

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('bundle.js');
  });

  it('fails when the file is only left over from before the run', () => {
    // ARRANGE
    const project = projectOnBranch(bundling('exit 0'));
    const longAgoSeconds = 1_000_000_000;
    writeFiles(project.folder, { 'bundle.js': 'old\n' });
    utimesSync(join(project.folder, 'bundle.js'), longAgoSeconds, longAgoSeconds);

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(1);
    expect(outcome.stdout).toContain('bundle.js');
  });
});

describe('edge cases', () => {
  it('runs a check once more when its file is missing, and says so', () => {
    // ARRANGE
    const secondAttemptWrites = 'if [ -e tried ]; then echo done > bundle.js; fi; touch tried';
    const project = projectOnBranch(bundling(secondAttemptWrites));

    // ACT
    const outcome = verify(project, 'unit');

    // ASSERT
    expect(outcome.status).toBe(0);
    expect(outcome.stdout).toContain('bundle.js');
    expect(attempts(project.folder)).toHaveLength(2);
  });
});
