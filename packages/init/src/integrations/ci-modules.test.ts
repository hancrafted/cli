import { spawnSync } from 'node:child_process';
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Answers, IntegrationId } from '../plan/plan.types.ts';
import { fullPreset } from '../plan/preset.pure.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const MODULE_FILES: Record<string, string> = {
  'github-ci': '.github/workflows/ci.yml',
  nightly: '.github/workflows/nightly.yml',
  trivy: '.github/workflows/security.yml',
  dependabot: '.github/dependabot.yml',
  'eval-manual': '.github/workflows/eval.yml',
};

const SUPPORT: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation', 'eval'];

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  shell?: string;
  if?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

interface Job {
  env?: Record<string, string>;
  environment?: string;
  permissions?: Record<string, string> | string;
  steps: Step[];
}

interface Workflow {
  on: Record<string, unknown>;
  env?: Record<string, string>;
  permissions?: Record<string, string> | string;
  jobs: Record<string, Job>;
}

const MODULE_WORKFLOWS = ['ci', 'nightly', 'security', 'eval'];
const SECRET_NAMES = ['ANTHROPIC_API_KEY', 'COPILOT_GITHUB_TOKEN'];
const SENTINELS: Record<string, string> = {
  ANTHROPIC_API_KEY: 'sentinel-anthropic-value',
  COPILOT_GITHUB_TOKEN: 'sentinel-copilot-value',
};
const REPORT_PATH = 'evals/skills/${{ inputs.skill }}/results/*/report.md';

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-ci-modules-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function generate(integrations: IntegrationId[]): Promise<string[]> {
  const answers: Answers = { integrations };
  const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
  await runHarness(ports, answers, { cwd, facts: GREENFIELD });
  const folder = join(cwd, '.github');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(cwd.length + 1))
    .sort();
}

const read = (path: string): string => readFileSync(join(cwd, path), 'utf8');

const workflow = (path: string): Workflow => parse(read(path)) as Workflow;

const jobSteps = (flow: Workflow): Step[] => Object.values(flow.jobs).flatMap((job) => job.steps);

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
  const runStep = jobSteps(flow).find((step) => step.run?.includes("['eval'"));
  const checks: [string, boolean][] = [
    ['it starts only by workflow_dispatch', triggers.length === 1 && triggers[0] === 'workflow_dispatch'],
    ['it never triggers on a change', !triggers.some((trigger) => TRIGGERS_ON_CHANGE.includes(trigger))],
    [
      'it takes a skill input and a provider filter input',
      ['skill', 'providers'].every((name) => name in inputsOf(flow)),
    ],
    ['the job sets EVALS_LIVE=1', Object.values(flow.jobs).every((job) => job.env?.EVALS_LIVE === '1')],
    ['it runs hancrafted eval', runStep?.run?.includes("['eval'") === true],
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

function binaryProblems(flow: Workflow, plans: Record<string, string>): string[] {
  return Object.entries(plans)
    .filter(([id, plan]) => !flow.jobs[id]?.steps.some((step) => step.run?.startsWith(`hancrafted verify ${plan}`)))
    .map(([id, plan]) => `job ${id} does not call hancrafted verify ${plan}`);
}

const GATE_PLANS = { static: 'static', unit: 'unit', build: 'build' };
const NIGHTLY_PLANS = { slow: 'nightly', mutation: 'mutation' };

interface InstallRun {
  code: number | null;
  stderr: string;
  installed: string | undefined;
  executable: boolean;
  path: string;
}

const PRELOAD = `
const mode = process.env.FETCH_MODE;
globalThis.fetch = async (url) => {
  process.stderr.write('fetch ' + url + '\\n');
  const sum = require('node:crypto').createHash('sha256').update('binary-bytes').digest('hex');
  if (mode === 'present') return new Response(url.endsWith('.sha256') ? sum + '  hancrafted-linux-x64\\n' : 'binary-bytes', { status: 200 });
  return new Response('not found', { status: 404 });
};
`;

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function installRun(extraEnv: Record<string, string>): InstallRun {
  const flow = workflow('.github/workflows/ci.yml');
  const install = flow.jobs.static.steps.find((step) => step.name === 'Install hancrafted');
  const runner = join(cwd, 'runner');
  mkdirSync(runner);
  writeFileSync(join(cwd, 'install.cjs'), install!.run!);
  writeFileSync(join(cwd, 'preload.cjs'), PRELOAD);
  writeFileSync(join(cwd, 'github-path'), '');
  const result = spawnSync('node', ['--require', join(cwd, 'preload.cjs'), join(cwd, 'install.cjs')], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', RUNNER_TEMP: runner, GITHUB_PATH: join(cwd, 'github-path'), ...extraEnv },
  });
  const binary = join(runner, 'hancrafted');
  return {
    code: result.status,
    stderr: result.stderr,
    installed: existsSync(binary) ? readFileSync(binary, 'utf8') : undefined,
    executable: isExecutable(binary),
    path: readFileSync(join(cwd, 'github-path'), 'utf8'),
  };
}

interface EvalRun {
  code: number | null;
  output: string;
  calls: string[][];
}

function evalRun(variables: Record<string, string>, skillFolder?: string): EvalRun {
  const step = jobSteps(workflow('.github/workflows/eval.yml')).find((candidate) => candidate.run?.includes("['eval'"));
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

describe('success cases', () => {
  describe('ci modules', () => {
    it.each(Object.entries(MODULE_FILES))(
      'writes the %s module as %s and nothing else under .github',
      async (id, file) => {
        // ARRANGE
        const integrations = [...SUPPORT, id as IntegrationId];
        // ACT
        const written = await generate(integrations);
        // ASSERT
        expect(written).toEqual([file]);
      },
    );

    it('writes all five modules with the full preset', async () => {
      // ARRANGE
      const integrations = fullPreset().integrations;
      // ACT
      const written = await generate(integrations);
      // ASSERT
      expect(written).toEqual(Object.values(MODULE_FILES).sort());
    });

    it('writes no workflow when no module is selected', async () => {
      // ARRANGE
      const integrations = SUPPORT;
      // ACT
      const written = await generate(integrations);
      // ASSERT
      expect(written).toEqual([]);
    });

    it('calls hancrafted verify once per gate job and once per nightly job', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const problems = [
        ...binaryProblems(workflow('.github/workflows/ci.yml'), GATE_PLANS),
        ...binaryProblems(workflow('.github/workflows/nightly.yml'), NIGHTLY_PLANS),
      ];
      // ASSERT
      expect(problems).toEqual([]);
    });

    it('starts the eval workflow by hand only, with live evals, a provider filter and repository secrets', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const problems = evalProblems(workflow('.github/workflows/eval.yml'));
      // ASSERT
      expect(problems).toEqual([]);
    });

    it('passes the skill and the provider filter to hancrafted eval through the environment, not the script text', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = jobSteps(workflow('.github/workflows/eval.yml')).find((step) => step.run?.includes("['eval'"));
      // ASSERT
      expect(run?.env).toMatchObject({ SKILL: '${{ inputs.skill }}', PROVIDERS: '${{ inputs.providers }}' });
      expect(run?.run).not.toContain('${{');
    });

    it.each(MODULE_WORKFLOWS)(
      'grants the %s workflow read access to contents and nothing at the workflow level',
      async (name) => {
        // ARRANGE
        await generate(fullPreset().integrations);
        // ACT
        const flow = workflow(`.github/workflows/${name}.yml`);
        // ASSERT
        expect(flow.permissions).toEqual({ contents: 'read' });
      },
    );

    it('grants issues write to the nightly report job and to no other job of any module', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const granted = MODULE_WORKFLOWS.flatMap((name) =>
        Object.entries(workflow(`.github/workflows/${name}.yml`).jobs)
          .filter(([, job]) => job.permissions !== undefined)
          .map(([id, job]) => [`${name}/${id}`, job.permissions]),
      );
      // ASSERT
      expect(granted).toEqual([['nightly/report', { issues: 'write' }]]);
    });

    it('runs hancrafted eval with the skill and the provider filter, and prints no secret', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: 'refine', PROVIDERS: 'claude-.*' }, 'refine');
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.calls).toEqual([['eval', 'refine', '--filter-providers', 'claude-.*']]);
      expect(Object.values(SENTINELS).filter((value) => run.output.includes(value))).toEqual([]);
    });

    it('runs hancrafted eval over every provider when the filter is empty', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      // ACT
      const run = evalRun({ SKILL: 'refine' }, 'refine');
      // ASSERT
      expect(run.calls).toEqual([['eval', 'refine']]);
    });

    it('bumps the github-actions ecosystem weekly', async () => {
      // ARRANGE
      await generate([...SUPPORT, 'dependabot']);
      // ACT
      const config = parse(read('.github/dependabot.yml')) as {
        updates: { 'package-ecosystem': string; schedule: { interval: string } }[];
      };
      // ASSERT
      expect(config.updates).toEqual([
        {
          'package-ecosystem': 'github-actions',
          directory: '/',
          schedule: { interval: 'weekly' },
          ignore: [
            { 'dependency-name': '*', 'update-types': ['version-update:semver-minor', 'version-update:semver-patch'] },
          ],
        },
      ]);
    });

    it('ignores minor and patch releases of every action so only a new major opens a pull request', async () => {
      // ARRANGE
      const expectedIgnore = [
        { 'dependency-name': '*', 'update-types': ['version-update:semver-minor', 'version-update:semver-patch'] },
      ];
      await generate([...SUPPORT, 'dependabot']);
      // ACT
      const config = parse(read('.github/dependabot.yml')) as { updates: { ignore?: unknown }[] };
      // ASSERT
      expect(config.updates[0]?.ignore).toEqual(expectedIgnore);
    });
  });

  describe('the hancrafted install step', () => {
    beforeEach(async () => {
      await generate(['github-ci']);
    });

    it('downloads the linux-x64 asset of the pinned version and puts it on the path when the release exists', () => {
      // ARRANGE
      const env = { FETCH_MODE: 'present' };
      // ACT
      const run = installRun(env);
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe('binary-bytes');
      expect(run.executable).toBe(true);
      expect(run.path).toContain('runner');
      expect(run.stderr).toContain('releases/download/v0.2.0/hancrafted-linux-x64');
    });

    it('installs the file HANCRAFTED_BINARY names without any download', () => {
      // ARRANGE
      writeFileSync(join(cwd, 'supplied'), 'supplied-bytes');
      chmodSync(join(cwd, 'supplied'), 0o644);
      // ACT
      const run = installRun({ FETCH_MODE: 'absent', HANCRAFTED_BINARY: join(cwd, 'supplied') });
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe('supplied-bytes');
      expect(run.executable).toBe(true);
      expect(run.stderr).not.toContain('fetch ');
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

    it('reports a gate job that does not call the binary', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      const flow = workflow('.github/workflows/ci.yml');
      flow.jobs.unit.steps = flow.jobs.unit.steps.map((step) =>
        step.run?.startsWith('hancrafted verify') ? { ...step, run: 'npm test' } : step,
      );
      // ACT
      const problems = binaryProblems(flow, GATE_PLANS);
      // ASSERT
      expect(problems).toEqual(['job unit does not call hancrafted verify unit']);
    });

    it('reports a nightly job that does not call the binary', async () => {
      // ARRANGE
      await generate(fullPreset().integrations);
      const flow = workflow('.github/workflows/nightly.yml');
      flow.jobs.mutation.steps = flow.jobs.mutation.steps.filter((step) => !step.run?.startsWith('hancrafted verify'));
      // ACT
      const problems = binaryProblems(flow, NIGHTLY_PLANS);
      // ASSERT
      expect(problems).toEqual(['job mutation does not call hancrafted verify mutation']);
    });
  });

  describe('the hancrafted install step', () => {
    beforeEach(async () => {
      await generate(['github-ci']);
    });

    it('fails with a message that names the missing asset and the published release it needs when no release exists', () => {
      // ARRANGE
      const env = { FETCH_MODE: 'absent' };
      // ACT
      const run = installRun(env);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.installed).toBeUndefined();
      expect(run.stderr).toContain('hancrafted v0.2.0 has no release asset');
      expect(run.stderr).toContain('hancrafted-linux-x64');
      expect(run.stderr).toContain('must name a published hancrafted release');
      expect(run.stderr).not.toContain('U7');
    });

    it.each(['../../evil', '1.0', '1.0.0/../x', ''])(
      'refuses the hancraftedVersion %j without a download',
      (version) => {
        // ARRANGE
        writeFileSync(join(cwd, 'harness.config.json'), JSON.stringify({ hancraftedVersion: version }));
        // ACT
        const run = installRun({ FETCH_MODE: 'present' });
        // ASSERT
        expect(run.code).toBe(1);
        expect(run.stderr).not.toContain('fetch ');
        expect(run.installed).toBeUndefined();
      },
    );

    it('fails when HANCRAFTED_BINARY names a file that is not there', () => {
      // ARRANGE
      const env = { FETCH_MODE: 'present', HANCRAFTED_BINARY: join(cwd, 'missing') };
      // ACT
      const run = installRun(env);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.installed).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('ci modules', () => {
    it('leaves the mutation job out of nightly when mutation is not selected', async () => {
      // ARRANGE
      await generate(['verify', 'nightly']);
      // ACT
      const flow = workflow('.github/workflows/nightly.yml');
      // ASSERT
      expect(Object.keys(flow.jobs)).toEqual(['slow', 'report']);
    });

    it('notices that eval-manual needs the eval integration when eval is not selected', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      // ACT
      const { actions } = await runHarness(ports, { integrations: ['eval-manual'] }, { cwd, facts: GREENFIELD });
      // ASSERT
      expect(actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : [])).join('\n')).toContain(
        'select the eval integration',
      );
    });

    it('does not notice when eval is selected with eval-manual', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      // ACT
      const { actions } = await runHarness(
        ports,
        { integrations: ['eval', 'eval-manual'] },
        { cwd, facts: GREENFIELD },
      );
      // ASSERT
      expect(actions.flatMap((action) => (action.kind === 'notice' ? [action.message] : [])).join('\n')).not.toContain(
        'select the eval integration',
      );
    });
  });
});
