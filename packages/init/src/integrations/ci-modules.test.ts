import { spawnSync } from 'node:child_process';
import {
  chmodSync,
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
  env?: Record<string, string>;
}

interface Job {
  env?: Record<string, string>;
  steps: Step[];
}

interface Workflow {
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}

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
      'the provider secrets come from repository secrets, on the run step alone',
      jobSteps(flow).every((step) =>
        Object.values(step.env ?? {}).some((value) => /secrets\./.test(value)) ? step === runStep : true,
      ) &&
        ['ANTHROPIC_API_KEY', 'COPILOT_GITHUB_TOKEN'].every(
          (name) => runStep?.env?.[name] === `\${{ secrets.${name} }}`,
        ),
    ],
    ['nothing echoes a secret', !jobSteps(flow).some((step) => /echo|console\.log|secrets\./.test(step.run ?? ''))],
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
  path: string;
}

const PRELOAD = `
const mode = process.env.FETCH_MODE;
globalThis.fetch = async (url) => {
  process.stderr.write('fetch ' + url + '\\n');
  if (mode === 'present') return new Response('binary-bytes', { status: 200 });
  return new Response('not found', { status: 404 });
};
`;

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
    path: readFileSync(join(cwd, 'github-path'), 'utf8'),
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

    it('bumps the github-actions ecosystem weekly', async () => {
      // ARRANGE
      await generate([...SUPPORT, 'dependabot']);
      // ACT
      const config = parse(read('.github/dependabot.yml')) as {
        updates: { 'package-ecosystem': string; schedule: { interval: string } }[];
      };
      // ASSERT
      expect(config.updates).toEqual([
        { 'package-ecosystem': 'github-actions', directory: '/', schedule: { interval: 'weekly' } },
      ]);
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
      expect(run.path).toContain('runner');
      expect(run.stderr).toContain('releases/download/v0.2.0/hancrafted-linux-x64');
    });

    it('installs the file HANCRAFTED_BINARY names without any download', () => {
      // ARRANGE
      writeFileSync(join(cwd, 'supplied'), 'supplied-bytes');
      chmodSync(join(cwd, 'supplied'), 0o755);
      // ACT
      const run = installRun({ FETCH_MODE: 'absent', HANCRAFTED_BINARY: join(cwd, 'supplied') });
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe('supplied-bytes');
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
        'nothing echoes a secret',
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

    it('fails with a message that names the missing asset, U7 and the override when no release exists', () => {
      // ARRANGE
      const env = { FETCH_MODE: 'absent' };
      // ACT
      const run = installRun(env);
      // ASSERT
      expect(run.code).toBe(1);
      expect(run.installed).toBeUndefined();
      expect(run.stderr).toContain('hancrafted v0.2.0 has no release asset');
      expect(run.stderr).toContain('hancrafted-linux-x64');
      expect(run.stderr).toContain('U7');
      expect(run.stderr).toContain('HANCRAFTED_BINARY');
    });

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
