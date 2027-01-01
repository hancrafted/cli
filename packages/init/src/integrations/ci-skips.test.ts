import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { CiBinary } from '../plan/plan.types.ts';
import { GREENFIELD } from '../testing.ts';
import { ciWorkflow } from './github-ci-workflow.pure.ts';

type Result = 'success' | 'failure' | 'cancelled' | 'skipped';

interface Need {
  result: Result;
  outputs: Record<string, string>;
}

type Needs = Record<string, Need>;

interface Job {
  if?: string;
  needs?: string | string[];
  outputs?: Record<string, string>;
  steps: { id?: string; run?: string; env?: Record<string, string> }[];
}

const BINARY: CiBinary = { command: 'npm run build', path: 'dist/hancrafted-linux-x64' };

const jobsOf = (ciBinary?: CiBinary): Record<string, Job> => {
  const answers = { integrations: [], ...(ciBinary === undefined ? {} : { ciBinary }) };
  return (parse(ciWorkflow({ facts: GREENFIELD, answers })) as { jobs: Record<string, Job> }).jobs;
};

const need = (result: Result, outputs: Record<string, string> = {}): Need => ({ result, outputs });

const SAID_SKIP = need('success', { unit: 'skip', build: 'skip' });

const SAID_RUN = need('success', { unit: 'run', build: 'run' });

const starts = (job: Job, needs: Needs, cancelled = false): boolean => {
  const expression = String(job.if).replace(/^\$\{\{(.*)\}\}$/, '$1');
  const success = () => Object.values(needs).every(({ result }) => result === 'success');
  return runInNewContext(expression, { needs, success, cancelled: () => cancelled }) as boolean;
};

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'harness-ci-skips-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

function runScript(script: string, variables: Record<string, string>) {
  const file = join(folder, 'step.cjs');
  writeFileSync(file, script);
  const path = [join(folder, 'bin'), process.env.PATH ?? ''].join(delimiter);
  return spawnSync('node', [file], { cwd: folder, encoding: 'utf8', env: { PATH: path, ...variables } });
}

function gate(needs: Needs): { code: number | null; errors: string } {
  const [step] = jobsOf().gate.steps;
  expect(step.env).toEqual({ NEEDS: '${{ toJSON(needs) }}' });
  const { status, stderr } = runScript(step.run!, { NEEDS: JSON.stringify(needs) });
  return { code: status, errors: stderr };
}

function classify(fakeVerify: string): { code: number | null; outputs: string } {
  mkdirSync(join(folder, 'bin'));
  const fake = join(folder, 'bin', 'hancrafted');
  writeFileSync(fake, `#!/usr/bin/env node\nconst [, , command, plan, flag] = process.argv;\n${fakeVerify}\n`);
  chmodSync(fake, 0o755);
  const output = join(folder, 'github-output');
  writeFileSync(output, '');
  const step = jobsOf().changes.steps.find(({ id }) => id === 'verdicts');
  const { status } = runScript(step!.run!, { GITHUB_OUTPUT: output });
  return { code: status, outputs: readFileSync(output, 'utf8') };
}

const CHECKED = { static: need('success'), unit: need('success'), build: need('success') };

const LEFT_OUT = { static: need('success'), unit: need('skipped'), build: need('skipped') };

describe('success cases', () => {
  describe('changes job', () => {
    it('writes the verdict of hancrafted verify --skippable for unit and build', () => {
      // ARRANGE
      const fake =
        "console.log([command, flag].join(' ') === 'verify --skippable' && plan === 'unit' ? 'skip' : 'run');";
      // ACT
      const actual = classify(fake);
      // ASSERT
      expect(actual).toEqual({ code: 0, outputs: 'unit=skip\nbuild=run\n' });
    });

    it('runs on pull requests only and hands both verdicts to the other jobs', () => {
      // ARRANGE
      // ACT
      const { changes } = jobsOf();
      // ASSERT
      expect(changes.if).toBe("github.event_name == 'pull_request'");
      expect(changes.outputs).toEqual({
        unit: '${{ steps.verdicts.outputs.unit }}',
        build: '${{ steps.verdicts.outputs.build }}',
      });
    });
  });

  describe('unit and build jobs', () => {
    it.each(['unit', 'build'])('%s does not start on a docs-only change and starts on a code change', (id) => {
      // ARRANGE
      const job = jobsOf()[id];
      // ACT
      const actual = [SAID_SKIP, SAID_RUN].map((changes) => starts(job, { changes }));
      // ASSERT
      expect(actual).toEqual([false, true]);
    });
  });

  describe('gate job', () => {
    it.each([
      ['every job passed', { changes: SAID_RUN, ...CHECKED }],
      ['unit and build were skipped on a docs-only change', { changes: SAID_SKIP, ...LEFT_OUT }],
      ['the changes job failed and every job ran and passed', { changes: need('failure'), ...CHECKED }],
      ['a push skipped the changes job and every job passed', { changes: need('skipped'), ...CHECKED }],
    ])('passes when %s', (_what, needs) => {
      // ARRANGE
      // ACT
      const actual = gate(needs);
      // ASSERT
      expect(actual).toEqual({ code: 0, errors: '' });
    });
  });
});

describe('failure cases', () => {
  describe('changes job', () => {
    it('fails when hancrafted verify cannot answer', () => {
      // ARRANGE
      const fake = "if (plan === 'build') process.exit(1); console.log('skip');";
      // ACT
      const { code } = classify(fake);
      // ASSERT
      expect(code).not.toBe(0);
    });
  });

  describe('unit and build jobs', () => {
    it.each(['unit', 'build'])('%s starts when the changes job failed, even after it wrote a skip', (id) => {
      // ARRANGE
      const job = jobsOf()[id];
      const failed = [need('failure'), need('cancelled'), need('failure', { unit: 'skip', build: 'skip' })];
      // ACT
      const actual = failed.map((changes) => starts(job, { changes }));
      // ASSERT
      expect(actual).toEqual([true, true, true]);
    });
  });

  describe('gate job', () => {
    it.each([
      ['unit', 'skipped on a code change', { changes: SAID_RUN, ...CHECKED, unit: need('skipped') }],
      ['build', 'skipped on a code change', { changes: SAID_RUN, ...CHECKED, build: need('skipped') }],
      [
        'build',
        'skipped when only unit may be',
        { changes: need('success', { unit: 'skip', build: 'run' }), ...LEFT_OUT },
      ],
      ['unit', 'skipped with no verdict', { changes: need('success'), ...CHECKED, unit: need('skipped') }],
      [
        'unit',
        'skipped after a failed changes job',
        { changes: need('failure', { unit: 'skip' }), ...CHECKED, unit: need('skipped') },
      ],
      ['unit', 'failed on a docs-only change', { changes: SAID_SKIP, ...LEFT_OUT, unit: need('failure') }],
      ['build', 'cancelled on a docs-only change', { changes: SAID_SKIP, ...LEFT_OUT, build: need('cancelled') }],
      ['static', 'failed on a docs-only change', { changes: SAID_SKIP, ...LEFT_OUT, static: need('failure') }],
      [
        'static',
        'skipped, whatever the changes job said',
        {
          changes: need('success', { static: 'skip', unit: 'skip', build: 'skip' }),
          ...LEFT_OUT,
          static: need('skipped'),
        },
      ],
    ])('fails and names %s when it was %s', (id, _what, needs) => {
      // ARRANGE
      // ACT
      const { code, errors } = gate(needs);
      // ASSERT
      expect(code).toBe(1);
      expect(errors).toContain(`::error::${id}: `);
    });
  });
});

describe('edge cases', () => {
  describe('unit and build jobs', () => {
    it.each(['unit', 'build'])('%s starts on a push, where the changes job is skipped', (id) => {
      // ARRANGE
      const job = jobsOf()[id];
      // ACT
      const actual = starts(job, { changes: need('skipped') });
      // ASSERT
      expect(actual).toBe(true);
    });

    it.each(['unit', 'build'])('%s does not start in a cancelled run', (id) => {
      // ARRANGE
      const job = jobsOf()[id];
      // ACT
      const actual = starts(job, { changes: SAID_RUN }, true);
      // ASSERT
      expect(actual).toBe(false);
    });
  });

  describe('ciBinary', () => {
    it('builds the binary for static and changes, which wait for no other job', () => {
      // ARRANGE
      // ACT
      const jobs = jobsOf(BINARY);
      // ASSERT
      expect(jobs.binary).not.toHaveProperty('if');
      expect([jobs.static.needs, jobs.changes.needs]).toEqual(['binary', 'binary']);
      expect([jobs.unit.needs, jobs.build.needs]).toEqual([
        ['binary', 'changes'],
        ['binary', 'changes'],
      ]);
    });

    it.each(['unit', 'build'])('%s starts only once the binary is built', (id) => {
      // ARRANGE
      const job = jobsOf(BINARY)[id];
      const skipped = need('skipped');
      // ACT
      const actual = (['success', 'failure'] as const).map((result) =>
        starts(job, { binary: need(result), changes: skipped }),
      );
      // ASSERT
      expect(actual).toEqual([true, false]);
    });
  });
});
