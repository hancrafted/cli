import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { writtenIn } from '../config/project-setup.testing.ts';
import type { Facts } from '../detect/facts.types.ts';
import { planHarness } from '../plan/plan-harness.impure.ts';
import type { Answers } from '../plan/plan.types.ts';
import { summarize } from '../plan/summary.pure.ts';
import {
  calls,
  cwd,
  FULL,
  greenfield,
  has,
  npmInstall,
  ports,
  read,
  readPkg,
  run,
  startEachTestInEmptyFolder,
  whenCommandRuns,
} from './testing/greenfield-project.impure.ts';
import type { Detector } from './testing/greenfield-project.types.ts';

startEachTestInEmptyFolder();

describe('success cases', () => {
  describe('run — the TypeScript project', () => {
    it('lets a source file import a sibling by its .ts name, the convention the hancrafted repo uses', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      const { compilerOptions } = JSON.parse(read('tsconfig.json'));
      expect(compilerOptions).toMatchObject({ allowImportingTsExtensions: true, noEmit: true });
    });

    it('marks the package as an ES module, so Node and Vite load the generated .ts configs as ESM', async () => {
      // ARRANGE
      // ACT
      await run(FULL, {});
      // ASSERT
      expect(readPkg()).toMatchObject({ type: 'module' });
    });
  });

  describe('run — TypeScript policy', () => {
    const typescriptSpec = (): string | undefined => npmInstall()?.args.find((a) => a.startsWith('typescript'));

    const facts =
      (over: Partial<Facts>): Detector =>
      async (dir) => ({ ...(await greenfield(dir)), ...over });

    it('installs TypeScript 6 and plans a notice for an API-dependent tool', async () => {
      // ARRANGE
      // ACT
      const { actions } = await run({ integrations: [] }, { detect: facts({ apiDependentTools: ['ts-jest'] }) });
      // ASSERT
      expect(typescriptSpec()).toBe('typescript@6');
      expect(summarize(actions).find((line) => line.startsWith('warning:'))).toMatch(/ts-jest/);
    });
  });

  describe('plan — nothing applied', () => {
    it('summarizes the plan, and planning writes nothing and runs no command', async () => {
      // ARRANGE
      const facts = await greenfield(cwd);
      // ACT
      const lines = summarize(planHarness(ports(), cwd, { answers: FULL, facts, version: '0.2.0' }));
      // ASSERT
      expect(lines.length).toBeGreaterThan(0);
      expect(has('package.json')).toBe(false);
      expect(has('.oxlintrc.json')).toBe(false);
      expect(has('.archgate/config.json')).toBe(false);
      expect(calls).toEqual([]);
    });
  });

  describe('run — greenfield foundation', () => {
    const FOUNDATION: Answers = { integrations: [] };

    const detect = async () => ({ ...(await greenfield(cwd)), defaultBranch: 'trunk' });

    it('writes .npmrc with save-prefix=~ before the first dependency install', async () => {
      // ARRANGE
      let npmrcAtInstall: string | undefined;
      whenCommandRuns((request) => {
        if (request.command === 'npm' && request.args[0] === 'install') npmrcAtInstall = read('.npmrc');
      });
      // ACT
      await run(FULL, { detect });
      // ASSERT
      expect(npmrcAtInstall).toContain('save-prefix=~');
    });

    it('writes engines.node and an .nvmrc', async () => {
      // ARRANGE
      // ACT
      await run(FOUNDATION, { detect });
      // ASSERT
      const actual = JSON.parse(read('package.json')).engines.node;
      expect(actual).toBe('>=24 <25 || >=26');
      expect(read('.nvmrc')).toBe('24\n');
    });
  });
});

describe('failure cases', () => {
  describe('run — greenfield foundation', () => {
    const FOUNDATION: Answers = { integrations: [] };

    const detect = async () => ({ ...(await greenfield(cwd)), defaultBranch: 'trunk' });

    it('keeps existing .npmrc lines around the managed block', async () => {
      // ARRANGE
      writeFileSync(join(cwd, '.npmrc'), 'registry=https://example.test/\n');
      // ACT
      await run(FOUNDATION, { detect });
      // ASSERT
      expect(read('.npmrc')).toContain('registry=https://example.test/');
      expect(read('.npmrc')).toContain('save-prefix=~');
    });
  });
});

describe('edge cases', () => {
  describe('run — TypeScript policy', () => {
    const typescriptSpec = (): string | undefined => npmInstall()?.args.find((a) => a.startsWith('typescript'));

    const facts =
      (over: Partial<Facts>): Detector =>
      async (dir) => ({ ...(await greenfield(dir)), ...over });

    it('installs TypeScript 7 in a project without an API-dependent tool', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: ['vitest'] }, {});
      // ASSERT
      const actual = typescriptSpec();
      expect(actual).toBe('typescript@7');
    });

    it('never downgrades an installed newer TypeScript', async () => {
      // ARRANGE
      // ACT
      await run({ integrations: [] }, { detect: facts({ apiDependentTools: ['next'], typescriptMajor: 7 }) });
      // ASSERT
      const actual = typescriptSpec();
      expect(actual).toBeUndefined();
    });
  });

  describe('run — greenfield foundation', () => {
    const FOUNDATION: Answers = { integrations: [] };

    const detect = async () => ({ ...(await greenfield(cwd)), defaultBranch: 'trunk' });

    it('seeds hancrafted.config.yaml from detected facts', async () => {
      // ARRANGE
      // ACT
      await run(FOUNDATION, { detect });
      // ASSERT
      const actual = writtenIn(read('hancrafted.config.yaml')).project?.baseBranch;
      expect(actual).toBe('trunk');
    });

    it('never overwrites hancrafted.config.yaml on a later run', async () => {
      // ARRANGE
      const mine = 'project: { baseBranch: mine }\n';
      writeFileSync(join(cwd, 'hancrafted.config.yaml'), mine);
      // ACT
      await run(FOUNDATION, { detect });
      // ASSERT
      expect(read('hancrafted.config.yaml')).toBe(mine);
    });

    it('generates npm scripts without POSIX shell code', async () => {
      // ARRANGE
      const posix = /\$|`|;|\|\||[^|]\|[^|]|[<>]|^\s*[A-Z_]+=|\b(rm|cp|mv|cat|export|sh|bash|test)\b/;
      // ACT
      await run(FULL, { detect });
      // ASSERT
      for (const [name, script] of Object.entries(readPkg().scripts)) {
        expect(script, `script ${name}`).not.toMatch(posix);
      }
    });
  });
});
