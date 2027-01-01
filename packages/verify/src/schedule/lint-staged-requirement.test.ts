import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Plan, VerifyConfig } from '../plan/plan.types.ts';
import { planFor } from '../plan/plans.pure.ts';
import { gitRunner } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { runPlan } from './run-plan.impure.ts';

const CONFIG: VerifyConfig = {
  baseBranch: 'main',
  buildScript: null,
  buildGlobs: [],
  extraSteps: [],
  hooks: [],
  docsGlobs: [],
  testBudgetMilliseconds: 3_000,
  mutation: { minScore: 60, timeBudgetSeconds: 300 },
};
const RAN_MARKER = 'lint-staged-ran';
const SKIPPED = '○ lint-staged skipped (lint-staged is not installed or has no configuration)\n';

let root: string;
let project: AbsolutePath;

const git = gitRunner(nodePorts());

function lintStagedPhase(): Plan {
  const { plan } = planFor('commit', CONFIG, { kind: 'staged', paths: ['a.ts'] });
  return { ...plan, phases: plan.phases.slice(0, 1) };
}

function write(folder: string, file: string, text: string): void {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), text);
}

function installLintStaged(folder: string): void {
  write(folder, 'node_modules/.bin/lint-staged', `#!/bin/sh\ntouch "${join(folder, RAN_MARKER)}"\n`);
  chmodSync(join(folder, 'node_modules/.bin/lint-staged'), 0o755);
}

async function verifyIn(where: {
  root: AbsolutePath;
  checkout: AbsolutePath;
}): Promise<{ passed: boolean; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool: grantingPool(),
    ports: nodePorts(),
    ...where,
    owner: { repo: where.checkout, worktree: where.root },
    testBudgetMilliseconds: 3_000,
  };
  const passed = await runPlan(lintStagedPhase(), context, io);
  return { passed, out: printed.join('') };
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'lint-staged-requirement-')));
  project = join(root, 'project') as AbsolutePath;
  write(project, 'package.json', '{}\n');
  installLintStaged(project);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('the lint-staged step of verify commit', () => {
    it('runs lint-staged when a .lintstagedrc.json configures it', async () => {
      // ARRANGE
      write(project, '.lintstagedrc.json', '{ "*.ts": "true" }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('runs lint-staged when package.json configures it under the lint-staged key', async () => {
      // ARRANGE
      write(project, 'package.json', '{ "lint-staged": { "*.ts": "true" } }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('runs lint-staged when only a nested folder of the repository configures it', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, 'packages/app/.lintstagedrc.json', '{ "*.ts": "true" }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('runs lint-staged when a nested package.json configures it under the lint-staged key', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, 'packages/app/package.json', '{ "lint-staged": { "*.ts": "true" } }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('runs lint-staged when package.yaml configures it under the lint-staged key', async () => {
      // ARRANGE
      write(project, 'package.yaml', 'name: project\nlint-staged:\n  "*.ts": "true"\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('the lint-staged step of verify commit', () => {
    it('skips lint-staged, naming why, when it is installed with no configuration, since lint-staged would exit 1', async () => {
      // ARRANGE
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(existsSync(join(project, RAN_MARKER))).toBe(false);
    });

    it('skips lint-staged in a repository whose package manifests only list it as a dependency', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, 'package.json', '{ "devDependencies": { "lint-staged": "17.7.0" } }\n');
      write(project, 'packages/app/package.json', '{ "devDependencies": { "lint-staged": "17.7.0" } }\n');
      write(project, 'package.yml', 'devDependencies:\n  lint-staged: 17.7.0\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(existsSync(join(project, RAN_MARKER))).toBe(false);
    });

    it('skips when the only configuration is tracked but deleted from the working tree, since lint-staged cannot read it', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, '.lintstagedrc.json', '{}\n');
      await git(project, 'add', '.lintstagedrc.json');
      await git(project, 'commit', '--quiet', '-m', 'ship the empty config');
      rmSync(join(project, '.lintstagedrc.json'));
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(existsSync(join(project, RAN_MARKER))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('the lint-staged step of verify commit', () => {
    it('runs lint-staged configured by lint-staged.config.mjs, a name other than .lintstagedrc', async () => {
      // ARRANGE
      write(project, 'lint-staged.config.mjs', 'export default { "*.ts": "true" };\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('skips, rather than reports a lost tool, when only the checkout has a configuration', async () => {
      // ARRANGE
      const snapshot = join(root, 'snapshot') as AbsolutePath;
      const lostToolLine = 'not found in';
      write(snapshot, 'package.json', '{}\n');
      installLintStaged(snapshot);
      write(project, '.lintstagedrc.json', '{ "*.ts": "true" }\n');
      // ACT
      const outcome = await verifyIn({ root: snapshot, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.out).not.toContain(lostToolLine);
    });

    it('runs lint-staged when git ignores a configuration at the project root, since lint-staged also reads the folders above it', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, '.gitignore', '.lintstagedrc.json\n');
      write(project, '.lintstagedrc.json', '{ "*.ts": "true" }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(existsSync(join(project, RAN_MARKER))).toBe(true);
    });

    it('skips when the only nested configuration is one git ignores, since lint-staged ignores it too', async () => {
      // ARRANGE
      await git(project, 'init', '--quiet');
      write(project, '.gitignore', 'vendor/\n');
      write(project, 'vendor/tool/.lintstagedrc.json', '{ "*.ts": "true" }\n');
      // ACT
      const outcome = await verifyIn({ root: project, checkout: project });
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(existsSync(join(project, RAN_MARKER))).toBe(false);
    });
  });
});
