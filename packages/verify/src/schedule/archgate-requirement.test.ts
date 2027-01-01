import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Plan, PlanName, VerifyConfig } from '../plan/plan.types.ts';
import { planFor } from '../plan/plans.pure.ts';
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
const RAN_MARKER = 'archgate-ran';
const SKIPPED = '○ archgate skipped (archgate is not installed or has no .archgate/adrs folder here or above)\n';
const PLANS_WITH_ARCHGATE: PlanName[] = ['commit', 'all'];

let root: string;
let project: AbsolutePath;

function archgateOnly(name: PlanName): Plan {
  const { plan } = planFor(name, CONFIG, { kind: 'staged', paths: ['a.ts'] });
  return { ...plan, phases: [plan.phases.flat().filter((step) => step.name === 'archgate')] };
}

function write(folder: string, file: string, text: string): void {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), text);
}

function installArchgate(folder: string): void {
  write(folder, 'node_modules/.bin/archgate', `#!/bin/sh\ntouch "${join(folder, RAN_MARKER)}"\n`);
  chmodSync(join(folder, 'node_modules/.bin/archgate'), 0o755);
}

async function verify(name: PlanName): Promise<{ passed: boolean; out: string; ran: boolean }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool: grantingPool(),
    ports: nodePorts(),
    root: project,
    checkout: project,
    owner: { repo: project, worktree: project },
    testBudgetMilliseconds: 3_000,
  };
  const passed = await runPlan(archgateOnly(name), context, io);
  return { passed, out: printed.join(''), ran: existsSync(join(project, RAN_MARKER)) };
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'archgate-requirement-')));
  project = join(root, 'project') as AbsolutePath;
  write(project, 'package.json', '{}\n');
  installArchgate(project);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe.each(PLANS_WITH_ARCHGATE)('the archgate step of verify %s', (name) => {
    it('runs archgate when the project has a .archgate/adrs folder', async () => {
      // ARRANGE
      mkdirSync(join(project, '.archgate/adrs'), { recursive: true });
      // ACT
      const outcome = await verify(name);
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.ran).toBe(true);
    });

    it('runs archgate when a folder above the project has a .archgate/adrs folder, since archgate walks up to it', async () => {
      // ARRANGE
      mkdirSync(join(root, '.archgate/adrs'), { recursive: true });
      // ACT
      const outcome = await verify(name);
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.ran).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe.each(PLANS_WITH_ARCHGATE)('the archgate step of verify %s', (name) => {
    it('skips archgate, naming why, in a project that never chose archgate, since archgate would exit 1', async () => {
      // ARRANGE
      const before = existsSync(join(project, RAN_MARKER));
      // ACT
      const outcome = await verify(name);
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.ran).toBe(before);
    });
  });
});

describe('edge cases', () => {
  describe.each(PLANS_WITH_ARCHGATE)('the archgate step of verify %s', (name) => {
    it('skips archgate when .archgate holds no adrs folder, since archgate does not count it as a project', async () => {
      // ARRANGE
      mkdirSync(join(project, '.archgate'), { recursive: true });
      // ACT
      const outcome = await verify(name);
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.ran).toBe(false);
    });

    it('skips archgate when .archgate/adrs is a file rather than a folder', async () => {
      // ARRANGE
      write(project, '.archgate/adrs', '');
      // ACT
      const outcome = await verify(name);
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.ran).toBe(false);
    });
  });
});
