import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CiBinary, IntegrationId } from '../plan/plan.types.ts';
import {
  CONSUMERS,
  cwd,
  flow,
  generate,
  startEachTestInEmptyFolder,
  text,
} from './testing/generated-ci-binary.impure.ts';
import type { Job, Step, Workflow } from './testing/generated-ci-binary.types.ts';

const BINARY: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/hancrafted-linux-x64' };

const RUNNER_TEMP = '${{ runner.temp }}';

const SETUP_BUN_PIN = /^oven-sh\/setup-bun@[0-9a-f]{40}$/;

const needsList = (job: Job | undefined): string[] => [job?.needs ?? []].flat();

const overrideOf = (steps: Step[]): string =>
  String(steps.find((step) => step.name === 'Install hancrafted')?.env?.HANCRAFTED_BINARY);

function jobProblems(id: string, job: Job | undefined): string[] {
  const steps = job?.steps ?? [];
  const download = steps.find((step) => step.uses?.startsWith('actions/download-artifact@'));
  const checks: [string, boolean][] = [
    [`${id} does not need binary`, needsList(job).includes('binary')],
    [`${id} does not download the artifact`, download?.with?.name === 'hancrafted-binary'],
    [`${id} sets no HANCRAFTED_BINARY`, overrideOf(steps).endsWith('/hancrafted-linux-x64')],
    [`${id} downloads the release`, !JSON.stringify(job).includes('releases/download')],
  ];
  return checks.filter(([, ok]) => !ok).map(([problem]) => problem);
}

const wiringProblems = (file: string, workflow: Workflow): string[] =>
  (CONSUMERS[file] ?? []).flatMap((id) => jobProblems(id, workflow.jobs[id]));

interface InstallRun {
  code: number | null;
  installed: string | undefined;
  executable: boolean;
  path: string;
}

function installFromArtifact(binaryFile: string, withFile: boolean): InstallRun {
  const install = flow('ci.yml').jobs.static.steps.find((step) => step.name === 'Install hancrafted')!;
  const runner = join(cwd, 'runner');
  mkdirSync(join(runner, 'hancrafted-binary'), { recursive: true });
  if (withFile) writeFileSync(join(runner, 'hancrafted-binary', binaryFile), 'built-bytes', { mode: 0o644 });
  writeFileSync(join(cwd, 'install.cjs'), install.run!);
  writeFileSync(join(cwd, 'github-path'), '');
  const override = install.env!.HANCRAFTED_BINARY.replace('${{ runner.temp }}', runner);
  const result = spawnSync('node', [join(cwd, 'install.cjs')], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      RUNNER_TEMP: runner,
      GITHUB_PATH: join(cwd, 'github-path'),
      HANCRAFTED_BINARY: override,
    },
  });
  const installed = join(runner, 'hancrafted');
  let executable = true;
  try {
    accessSync(installed, constants.X_OK);
  } catch {
    executable = false;
  }
  return {
    code: result.status,
    installed: existsSync(installed) ? readFileSync(installed, 'utf8') : undefined,
    executable,
    path: readFileSync(join(cwd, 'github-path'), 'utf8'),
  };
}

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('ciBinary', () => {
    it('builds the binary in a binary job: node, bun pinned by commit SHA, the command, an uploaded artifact', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const steps = flow('ci.yml').jobs.binary.steps;
      // ASSERT
      const bun = steps.find((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
      expect(bun?.uses).toMatch(SETUP_BUN_PIN);
      expect(bun?.with?.['bun-version']).toBe('1.3.14');
      expect(steps.some((step) => step.run === BINARY.command)).toBe(true);
      const upload = steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
      expect(upload?.with).toMatchObject({
        name: 'hancrafted-binary',
        path: BINARY.path,
        'if-no-files-found': 'error',
        overwrite: true,
      });
      expect(steps.indexOf(upload!)).toBeGreaterThan(steps.findIndex((step) => step.run === BINARY.command));
    });

    it('sets up the pinned bun in the build job before verify build runs the bun build steps', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const steps = flow('ci.yml').jobs.build.steps;
      // ASSERT
      const bun = steps.findIndex((step) => step.uses?.startsWith('oven-sh/setup-bun@'));
      const verify = steps.findIndex((step) => step.run === 'hancrafted verify build');
      expect(steps[bun]?.uses).toMatch(SETUP_BUN_PIN);
      expect(steps[bun]?.with?.['bun-version']).toBe('1.3.14');
      expect(verify).toBeGreaterThan(bun);
      expect(bun).toBeGreaterThan(steps.findIndex((step) => step.uses?.startsWith('actions/setup-node@')));
    });

    it('sets up bun in the binary and build jobs only', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const withBun = Object.entries(flow('ci.yml').jobs)
        .filter(([, job]) => job.steps.some((step) => step.uses?.startsWith('oven-sh/setup-bun@')))
        .map(([id]) => id);
      // ASSERT
      expect(withBun).toEqual(['binary', 'build']);
    });

    it.each(Object.keys(CONSUMERS))(
      'downloads the artifact into the directory the HANCRAFTED_BINARY file sits in (%s)',
      async (file) => {
        // ARRANGE
        await generate(BINARY);
        const workflow = flow(file);
        // ACT
        const pairs = (CONSUMERS[file] ?? []).map((id) => {
          const steps = workflow.jobs[id].steps;
          const download = steps.find((step) => step.uses?.startsWith('actions/download-artifact@'));
          return [download?.with?.path, overrideOf(steps).replace(/\/[^/]*$/, '')];
        });
        // ASSERT
        expect(pairs.length).toBeGreaterThan(0);
        for (const [downloadPath, overrideDirectory] of pairs) expect(downloadPath).toBe(overrideDirectory);
      },
    );

    it.each(Object.keys(CONSUMERS))('feeds %s from the artifact and downloads no release', async (file) => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const problems = wiringProblems(file, flow(file));
      // ASSERT
      expect(problems).toEqual([]);
      expect(text(file)).not.toContain('releases/download');
    });

    it('makes the nightly report wait for the binary job so a failed build files an issue', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const needs = needsList(flow('nightly.yml').jobs.report);
      // ASSERT
      expect(needs).toEqual(['binary', 'slow', 'mutation']);
    });

    it('installs the downloaded file as an executable hancrafted on the path', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const run = installFromArtifact('hancrafted-linux-x64', true);
      // ASSERT
      expect(run.code).toBe(0);
      expect(run.installed).toBe('built-bytes');
      expect(run.executable).toBe(true);
      expect(run.path).toContain('runner');
    });
  });
});

describe('failure cases', () => {
  describe('ciBinary', () => {
    it.each([
      ['the needs edge', (job: Job) => delete job.needs, 'static does not need binary'],
      [
        'the artifact download',
        (job: Job) => (job.steps = job.steps.filter((step) => !step.uses?.startsWith('actions/download-artifact@'))),
        'static does not download the artifact',
      ],
      [
        'the HANCRAFTED_BINARY env',
        (job: Job) => delete job.steps.find((step) => step.name === 'Install hancrafted')!.env,
        'static sets no HANCRAFTED_BINARY',
      ],
    ])('reports a ci.yml edit that drops %s', async (_what, edit, problem) => {
      // ARRANGE
      await generate(BINARY);
      const workflow = flow('ci.yml');
      edit(workflow.jobs.static);
      // ACT
      const problems = wiringProblems('ci.yml', workflow);
      // ASSERT
      expect(problems).toContain(problem);
    });

    it('fails the install step when the artifact holds no binary', async () => {
      // ARRANGE
      await generate(BINARY);
      // ACT
      const run = installFromArtifact('hancrafted-linux-x64', false);
      // ASSERT
      expect(run.code).not.toBe(0);
      expect(run.installed).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('ciBinary', () => {
    it('keeps a command with quotes, a colon and a hash intact and names the artifact file by its basename in a subfolder', async () => {
      // ARRANGE
      const binary: CiBinary = { command: "echo 'it''s: done' # && npm run b", path: 'out/bin/tool' };
      // ACT
      await generate(binary);
      // ASSERT
      const workflow = flow('ci.yml');
      expect(workflow.jobs.binary.steps.some((step) => step.run === binary.command)).toBe(true);
      const install = workflow.jobs.static.steps.find((step) => step.name === 'Install hancrafted');
      expect(install?.env?.HANCRAFTED_BINARY).toBe('${{ runner.temp }}/hancrafted-binary/tool');
    });

    it.each([
      ['a colon and a space', 'dist/a: b'],
      ['a space and a hash', 'dist/a #b'],
      ['a quote', "dist/it's"],
    ])('renders valid YAML in every workflow for a path with %s', async (_what, path) => {
      // ARRANGE
      const binary: CiBinary = { command: 'npm run b', path };
      // ACT
      await generate(binary);
      // ASSERT
      for (const file of Object.keys(CONSUMERS)) {
        const workflow = flow(file);
        const id = CONSUMERS[file][0];
        expect(overrideOf(workflow.jobs[id].steps)).toBe(`${RUNNER_TEMP}/hancrafted-binary/${path.split('/').at(-1)}`);
      }
      const upload = flow('ci.yml').jobs.binary.steps.find((step) => step.uses?.startsWith('actions/upload-artifact@'));
      expect(upload?.with?.path).toBe(path);
    });

    it('sets up bun in no job when ciBinary is not set', async () => {
      // ARRANGE
      await generate(undefined);
      // ACT
      const workflow = text('ci.yml');
      // ASSERT
      expect(Object.keys(flow('ci.yml').jobs)).toEqual(['changes', 'static', 'unit', 'build', 'gate']);
      expect(workflow).not.toContain('oven-sh/setup-bun@');
    });

    it('renders no binary job in a workflow whose module is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['github-ci'];
      // ACT
      await generate(BINARY, integrations);
      // ASSERT
      expect(existsSync(join(cwd, '.github/workflows/nightly.yml'))).toBe(false);
      expect(Object.keys(flow('ci.yml').jobs)).toEqual(['binary', 'changes', 'static', 'unit', 'build', 'gate']);
    });
  });
});
