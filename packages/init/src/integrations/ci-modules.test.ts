import { spawnSync } from 'node:child_process';
import { accessSync, chmodSync, constants, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { IntegrationId } from '../plan/plan.types.ts';
import { fullPreset } from '../plan/preset.pure.ts';
import { cwd, generate, read, startEachTestInEmptyFolder, workflow } from './testing/generated-ci-modules.impure.ts';
import type { Workflow } from './testing/generated-ci-modules.types.ts';

const MODULE_FILES: Record<string, string> = {
  'github-ci': '.github/workflows/ci.yml',
  nightly: '.github/workflows/nightly.yml',
  trivy: '.github/workflows/security.yml',
  dependabot: '.github/dependabot.yml',
  'evals-manual': '.github/workflows/eval.yml',
};

const SUPPORT: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation', 'evals'];

const MODULE_WORKFLOWS = ['ci', 'nightly', 'security', 'eval'];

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

startEachTestInEmptyFolder();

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
        writeFileSync(join(cwd, 'hancrafted.config.yaml'), `hancraftedVersion: ${JSON.stringify(version)}\n`);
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
  });
});
