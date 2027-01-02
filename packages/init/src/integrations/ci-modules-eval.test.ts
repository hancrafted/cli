import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { describe, expect, it } from 'vitest';

import { fullPreset } from '../plan/preset.pure.ts';
import { GREENFIELD, recordingPorts, runHarness, SILENT } from '../testing.ts';
import {
  assets,
  cwd,
  generate,
  jobSteps,
  startEachTestInEmptyFolder,
  workflow,
} from './testing/generated-ci-modules.impure.ts';
import type { Step, Workflow } from './testing/generated-ci-modules.types.ts';

const SECRET_NAMES = ['ANTHROPIC_API_KEY', 'COPILOT_GITHUB_TOKEN'];

const SENTINELS: Record<string, string> = {
  ANTHROPIC_API_KEY: 'sentinel-anthropic-value',
  COPILOT_GITHUB_TOKEN: 'sentinel-copilot-value',
};

const REPORT_PATH = 'evals/skills/${{ inputs.skill }}/results/*/report.md';

const inputsOf = (flow: Workflow): object =>
  (flow.on.workflow_dispatch as { inputs?: object } | null | undefined)?.inputs ?? {};

const TRIGGERS_ON_CHANGE = ['push', 'pull_request', 'schedule', 'workflow_run', 'pull_request_target'];

const mentionsSecret = (scope: Record<string, string> | undefined): boolean =>
  Object.values(scope ?? {}).some((value) => /secrets\./.test(value));

const SECRET_PRINT = new RegExp(
  `secrets\\.|${SECRET_NAMES.join('|')}|printenv|JSON\\.stringify\\(\\s*(process\\.)?env\\b|console\\.(log|info|warn|debug)\\(\\s*(process\\.)?env\\s*\\)`,
);

function uploadsReportOnly(flow: Workflow, runStep: Step | undefined): boolean {
  const steps = jobSteps(flow);
  const upload = steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
  return (
    upload !== undefined &&
    upload.with?.path === REPORT_PATH &&
    upload.if === 'always()' &&
    steps.indexOf(upload) > steps.indexOf(runStep!)
  );
}

function evalProblems(flow: Workflow): string[] {
  const triggers = Object.keys(flow.on);
  const runStep = jobSteps(flow).find((step) => step.run?.includes("['evals'"));
  const checks: [string, boolean][] = [
    ['it starts only by workflow_dispatch', triggers.length === 1 && triggers[0] === 'workflow_dispatch'],
    ['it never triggers on a change', !triggers.some((trigger) => TRIGGERS_ON_CHANGE.includes(trigger))],
    [
      'it takes a skill input and a provider filter input',
      ['skill', 'providers'].every((name) => name in inputsOf(flow)),
    ],
    ['the job sets EVALS_LIVE=1', Object.values(flow.jobs).every((job) => job.env?.EVALS_LIVE === '1')],
    ['it runs hancrafted evals', runStep?.run?.includes("['evals'") === true],
    [
      'no secret sits in the workflow env or a job env',
      ![flow.env, ...Object.values(flow.jobs).map((job) => job.env)].some(mentionsSecret),
    ],
    [
      'a secret reaches the run step alone',
      jobSteps(flow).every((step) => step === runStep || !(mentionsSecret(step.env) || mentionsSecret(step.with))),
    ],
    [
      'the run step takes both provider secrets from repository secrets',
      SECRET_NAMES.every((name) => runStep?.env?.[name] === `\${{ secrets.${name} }}`),
    ],
    ['no step prints, names or dumps a secret', !jobSteps(flow).some((step) => SECRET_PRINT.test(step.run ?? ''))],
    ['the job runs under the evals environment', Object.values(flow.jobs).every((job) => job.environment === 'evals')],
    ['it uploads the report and nothing else', uploadsReportOnly(flow, runStep)],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

interface EvalRun {
  code: number | null;
  output: string;
  calls: string[][];
}

function evalRun(variables: Record<string, string>, skillFolder?: string): EvalRun {
  const step = jobSteps(workflow('.github/workflows/eval.yml')).find((candidate) =>
    candidate.run?.includes("['evals'"),
  );
  const bin = join(cwd, 'bin');
  const callsFile = join(cwd, 'calls.jsonl');
  mkdirSync(bin);
  writeFileSync(join(cwd, 'eval-step.cjs'), step!.run!);
  writeFileSync(
    join(bin, 'hancrafted'),
    `#!/usr/bin/env node\nprocess.getBuiltinModule('node:fs').appendFileSync(process.env.CALLS, JSON.stringify(process.argv.slice(2)) + '\\n');\n`,
  );
  chmodSync(join(bin, 'hancrafted'), 0o755);
  writeFileSync(callsFile, '');
  if (skillFolder !== undefined) {
    mkdirSync(join(cwd, 'evals/skills', skillFolder), { recursive: true });
    writeFileSync(join(cwd, 'evals/skills', skillFolder, 'promptfooconfig.yaml'), '');
  }
  const result = spawnSync('node', [join(cwd, 'eval-step.cjs')], {
    cwd,
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH ?? ''}`, CALLS: callsFile, PROVIDERS: '', ...SENTINELS, ...variables },
  });
  return {
    code: result.status,
    output: result.stdout + result.stderr,
    calls: readFileSync(callsFile, 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line) as string[]),
  };
}

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('ci modules', () => {
    it('starts the eval workflow by hand only, with live evals, a provider filter and repository secrets', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const problems = evalProblems(workflow('.github/workflows/eval.yml'));
      // ASSERT
      expect(problems).toEqual([]);
    });

    it('passes the skill and the provider filter to hancrafted evals through the environment, not the script text', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = jobSteps(workflow('.github/workflows/eval.yml')).find((step) => step.run?.includes("['evals'"));
      // ASSERT
      expect(run?.env).toMatchObject({ SKILL: '${{ inputs.skill }}', PROVIDERS: '${{ inputs.providers }}' });
      expect(run?.run).not.toContain('${{');
    });

    it('runs hancrafted evals with the skill and the provider filter, and prints no secret', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: 'refine', PROVIDERS: 'claude-.*' }, 'refine');
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.calls).toEqual([['evals', 'refine', '--filter-providers', 'claude-.*']]);
      expect(Object.values(SENTINELS).filter((value) => run.output.includes(value))).toEqual([]);
    });

    it('runs hancrafted evals over every provider when the filter is empty', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: 'refine' }, 'refine');
      // ASSERT
      expect(run.calls).toEqual([['evals', 'refine']]);
    });
  });
});

describe('failure cases', () => {
  describe('ci modules', () => {
    it.each([
      ['a push trigger', (flow: Workflow) => (flow.on.push = { branches: ['main'] }), 'it never triggers on a change'],
      ['a pull_request trigger', (flow: Workflow) => (flow.on.pull_request = null), 'it never triggers on a change'],
      [
        'a schedule trigger',
        (flow: Workflow) => (flow.on.schedule = [{ cron: '0 3 * * *' }]),
        'it never triggers on a change',
      ],
      [
        'no workflow_dispatch',
        (flow: Workflow) => delete flow.on.workflow_dispatch,
        'it starts only by workflow_dispatch',
      ],
      [
        'the provider filter input',
        (flow: Workflow) => delete (flow.on.workflow_dispatch as { inputs: Record<string, unknown> }).inputs.providers,
        'it takes a skill input and a provider filter input',
      ],
      [
        'EVALS_LIVE',
        (flow: Workflow) => Object.values(flow.jobs).forEach((job) => delete job.env),
        'the job sets EVALS_LIVE=1',
      ],
      [
        'a secret printed',
        (flow: Workflow) => (jobSteps(flow).at(-1)!.run = 'console.log(process.env.ANTHROPIC_API_KEY)'),
        'no step prints, names or dumps a secret',
      ],
    ])('reports an eval workflow with %s', async (_what, edit, problem) => {
      // ARRANGE
      await generate(fullPreset().integrations);
      const flow = workflow('.github/workflows/eval.yml');
      edit(flow);
      // ACT
      const problems = evalProblems(flow);
      // ASSERT
      expect(problems).toContain(problem);
    });

    it.each([
      [
        'a workflow env secret',
        (flow: Workflow) => (flow.env = { KEY: '${{ secrets.ANTHROPIC_API_KEY }}' }),
        'no secret sits in the workflow env or a job env',
      ],
      [
        'a job env secret',
        (flow: Workflow) =>
          (flow.jobs.eval.env = { ...flow.jobs.eval.env, ANTHROPIC_API_KEY: '${{ secrets.ANTHROPIC_API_KEY }}' }),
        'no secret sits in the workflow env or a job env',
      ],
      [
        'a secret on the install step',
        (flow: Workflow) => (flow.jobs.eval.steps[0].env = { KEY: '${{ secrets.COPILOT_GITHUB_TOKEN }}' }),
        'a secret reaches the run step alone',
      ],
      [
        'no evals environment',
        (flow: Workflow) => delete flow.jobs.eval.environment,
        'the job runs under the evals environment',
      ],
      [
        'a printed secret name',
        (flow: Workflow) =>
          (flow.jobs.eval.steps[0].run = "process.stdout.write(process.env.COPILOT_GITHUB_TOKEN ?? '')"),
        'no step prints, names or dumps a secret',
      ],
      [
        'an environment dump',
        (flow: Workflow) => (flow.jobs.eval.steps[0].run = 'printenv'),
        'no step prints, names or dumps a secret',
      ],
      [
        'no report upload',
        (flow: Workflow) => (flow.jobs.eval.steps = flow.jobs.eval.steps.filter((step) => step.uses === undefined)),
        'it uploads the report and nothing else',
      ],
      [
        'the whole results folder uploaded',
        (flow: Workflow) =>
          jobSteps(flow).forEach((step) => {
            if (step.with?.path === REPORT_PATH) step.with.path = 'evals/skills/${{ inputs.skill }}/results';
          }),
        'it uploads the report and nothing else',
      ],
    ])('reports an eval workflow with %s', async (_what, edit, problem) => {
      // ARRANGE
      await generate(fullPreset().integrations);
      const flow = workflow('.github/workflows/eval.yml');
      edit(flow);
      // ACT
      const problems = evalProblems(flow);
      // ASSERT
      expect(problems).toContain(problem);
    });

    it.each([
      ['an option', '--trace-content'],
      ['a subcommand name with no skill folder', 'export'],
      ['a path', '../refine'],
      ['upper case', 'Refine'],
      ['a space', 'refine --trace-content'],
      ['nothing', ''],
    ])('refuses the skill input %s without running hancrafted', async (_what, skill) => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: skill }, 'refine');
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.calls).toEqual([]);
    });

    it.each([
      ['an option', '--trace-content'],
      ['a command separator', 'claude;id'],
      ['a substitution', '$(id)'],
      ['a space', 'a b'],
    ])('refuses the providers input %s without running hancrafted', async (_what, providers) => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: 'refine', PROVIDERS: providers }, 'refine');
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.calls).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('ci modules', () => {
    it('notices that eval-manual needs the eval integration when eval is not selected', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      // ACT
      const { actions } = await runHarness(ports, { integrations: ['evals-manual'] }, { cwd, facts: GREENFIELD });
      // ASSERT
      expect(actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : [])).join('\n')).toContain(
        'evals-manual runs `hancrafted evals`, which needs promptfoo and an evals/ folder: select the evals integration with it.',
      );
    });

    it('does not notice when eval is selected with eval-manual', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      // ACT
      const { actions } = await runHarness(
        ports,
        { integrations: ['evals', 'evals-manual'] },
        { cwd, facts: GREENFIELD },
      );
      // ASSERT
      expect(actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : [])).join('\n')).not.toContain(
        'select the evals integration',
      );
    });
  });
});
