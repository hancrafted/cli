import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, Io, Ports } from '@hancrafted/kernel';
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
const TSC = realpathSync(fileURLToPath(new URL('../../../../node_modules/typescript/bin/tsc', import.meta.url)));
const SKIPPED = '○ typecheck skipped (tsc is not installed or found no TypeScript input to check)\n';
const RAN = /[✔✖] typecheck/;
const PASSED = '✔ typecheck';
const FAILED = '✖ typecheck';
const NO_INPUTS = 'TS18003';
const UNREADABLE_BASE = 'TS5083';
const SYNTAX_ERROR = 'TS1005';
const TSC_HELP = 'COMMON COMMANDS';
const INIT_TSCONFIG = { compilerOptions: { strict: true, noEmit: true }, include: ['src', '*.ts', '*.mts'] };

let root: string;
let project: AbsolutePath;

const git = gitRunner(nodePorts());

function typecheckOnly(): Plan {
  const { plan } = planFor('commit', CONFIG, { kind: 'staged', paths: ['package.json'] });
  return { ...plan, phases: [plan.phases.flat().filter(({ name }) => name === 'typecheck')] };
}

function write(file: string, text: string): void {
  mkdirSync(dirname(join(project, file)), { recursive: true });
  writeFileSync(join(project, file), text);
}

function tsconfig(settings: object): void {
  write('tsconfig.json', `${JSON.stringify(settings)}\n`);
}

function coloredPorts(): Ports {
  const real = nodePorts();
  const baseEnvironment: Ports['machine']['baseEnvironment'] = (extra = {}, omit) =>
    real.machine.baseEnvironment({ FORCE_COLOR: '1', ...extra }, omit);
  return { ...real, machine: { ...real.machine, baseEnvironment } };
}

async function verify(ports: Ports = nodePorts()): Promise<{ passed: boolean; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => '' };
  const context = {
    pool: grantingPool(),
    ports,
    root: project,
    checkout: project,
    owner: { repo: project, worktree: project },
    testBudgetMilliseconds: 3_000,
  };
  const passed = await runPlan(typecheckOnly(), context, io);
  return { passed, out: printed.join('') };
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'typescript-input-requirement-')));
  project = join(root, 'project') as AbsolutePath;
  write('package.json', '{}\n');
  write('.gitignore', 'node_modules/\n');
  mkdirSync(join(project, 'node_modules/.bin'), { recursive: true });
  symlinkSync(TSC, join(project, 'node_modules/.bin/tsc'));
  await git(project, 'init', '--quiet');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('the typecheck step of verify', () => {
    it('typechecks a project with a .ts file the tsconfig includes', async () => {
      // ARRANGE
      tsconfig(INIT_TSCONFIG);
      write('src/index.ts', 'export const answer: number = 42;\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(PASSED);
    });

    it('typechecks an allowJs project whose only inputs are .js files, since tsc has files to check', async () => {
      // ARRANGE
      tsconfig({ compilerOptions: { allowJs: true, checkJs: true, noEmit: true }, include: ['src'] });
      write('src/index.js', 'export const answer = 42;\nanswer.nope();\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
    });
  });
});

describe('failure cases', () => {
  describe('the typecheck step of verify', () => {
    it('blocks on a type error in a .ts file', async () => {
      // ARRANGE
      tsconfig(INIT_TSCONFIG);
      write('src/broken.ts', 'export const broken: number = "nope";\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
    });

    it.each(['.ts', '.mts', '.cts', '.tsx'])(
      'runs and fails when a %s file sits outside the tsconfig include, since that is a misconfiguration',
      async (extension) => {
        // ARRANGE
        tsconfig({ ...INIT_TSCONFIG, include: ['src'] });
        write(`scripts/tool${extension}`, 'export const x = 1;\n');
        // ACT
        const outcome = await verify();
        // ASSERT
        expect(outcome.passed).toBe(false);
        expect(outcome.out).toContain(FAILED);
        expect(outcome.out).toContain(NO_INPUTS);
      },
    );

    it('runs and fails when a .ts file has no tsconfig, since nothing would typecheck it', async () => {
      // ARRANGE
      write('src/index.ts', 'export const x = 1;\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
    });

    it('runs and fails when a tsconfig with no input extends a missing base, since tsc reports more than TS18003', async () => {
      // ARRANGE
      tsconfig({ extends: './missing-base.json', include: ['src'] });
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
      expect(outcome.out).toContain(UNREADABLE_BASE);
    });

    it('runs and fails when a tsconfig with no input has a syntax error, since tsc reports more than TS18003', async () => {
      // ARRANGE
      write('tsconfig.json', '{ "include": ["src",]] }\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
      expect(outcome.out).toContain(SYNTAX_ERROR);
    });
  });
});

describe('edge cases', () => {
  describe('the typecheck step of verify', () => {
    it('skips typecheck in a project with no tsconfig and no TypeScript file, since tsc would print its help and fail', async () => {
      // ARRANGE
      write('src/index.js', 'export const answer = 42;\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.out).not.toMatch(RAN);
    });

    it('typechecks against a tsconfig in a folder above the project, since tsc looks for one there', async () => {
      // ARRANGE
      write(
        '../tsconfig.json',
        '{ "compilerOptions": { "allowJs": true, "checkJs": true }, "include": ["project/src"] }\n',
      );
      write('src/index.js', 'export const answer = 42;\nanswer.nope();\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(false);
      expect(outcome.out).toContain(FAILED);
      expect(outcome.out).not.toContain(TSC_HELP);
    });

    it('skips typecheck, naming why, in a fresh init project with no TypeScript file, since tsc would exit with TS18003', async () => {
      // ARRANGE
      tsconfig(INIT_TSCONFIG);
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.out).not.toMatch(RAN);
    });

    it('skips typecheck in a project with no TypeScript file when the environment forces colored output', async () => {
      // ARRANGE
      tsconfig(INIT_TSCONFIG);
      // ACT
      const outcome = await verify(coloredPorts());
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
      expect(outcome.out).not.toMatch(RAN);
    });

    it('skips typecheck when the only .ts file is one git ignores', async () => {
      // ARRANGE
      tsconfig({ ...INIT_TSCONFIG, include: ['src'] });
      write('.gitignore', 'node_modules/\nvendor/\n');
      write('vendor/generated.ts', 'export const x = 1;\n');
      // ACT
      const outcome = await verify();
      // ASSERT
      expect(outcome.passed).toBe(true);
      expect(outcome.out).toContain(SKIPPED);
    });
  });
});
