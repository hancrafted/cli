import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { createLinter, type LintResult } from 'actionlint';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CiBinary, IntegrationId } from '../plan/plan.types.ts';
import { fullPreset } from '../plan/preset.pure.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const WORKFLOW_MODULES: Record<string, string> = {
  'github-ci': 'ci.yml',
  nightly: 'nightly.yml',
  trivy: 'security.yml',
  'evals-manual': 'eval.yml',
};

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-actionlint-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function lintText(text: string, file: string): Promise<LintResult[]> {
  const lintWorkflow = await createLinter();
  return lintWorkflow(text, file);
}

async function lint(integrations: IntegrationId[], file: string, ciBinary?: CiBinary): Promise<LintResult[]> {
  const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
  await runHarness(
    ports,
    { integrations, ...(ciBinary === undefined ? {} : { ciBinary }) },
    { cwd, facts: GREENFIELD },
  );
  return lintText(readFileSync(join(cwd, '.github/workflows', file), 'utf8'), file);
}

describe('success cases', () => {
  describe('actionlint', () => {
    it.each(Object.entries(WORKFLOW_MODULES))('reports nothing for the %s module (%s)', async (id, file) => {
      // ARRANGE
      const integrations = [...fullPreset().integrations.filter((candidate) => candidate !== id), id as IntegrationId];
      // ACT
      const problems = await lint(integrations, file);
      // ASSERT
      expect(problems).toEqual([]);
    });

    it.each(Object.entries(WORKFLOW_MODULES).filter(([id]) => id !== 'trivy'))(
      'reports nothing for the %s module (%s) built from source with ciBinary, its path holding a colon and a hash',
      async (id, file) => {
        // ARRANGE
        const integrations = [
          ...fullPreset().integrations.filter((candidate) => candidate !== id),
          id as IntegrationId,
        ];
        const ciBinary: CiBinary = { command: 'npm run -s build:bin:linux-x64', path: 'dist/a: b #c' };
        // ACT
        const problems = await lint(integrations, file, ciBinary);
        // ASSERT
        expect(problems).toEqual([]);
      },
    );
  });
});

describe('failure cases', () => {
  describe('actionlint', () => {
    it('reports a workflow whose job needs a job that does not exist', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      await runHarness(ports, { integrations: ['github-ci'] }, { cwd, facts: GREENFIELD });
      const text = readFileSync(join(cwd, '.github/workflows/ci.yml'), 'utf8');
      const broken = text.replace('needs: [changes, static, unit, build]', 'needs: [static, nope]');
      // ACT
      const problems = await lintText(broken, 'ci.yml');
      // ASSERT
      expect(problems.map((problem) => problem.message).join('\n')).toContain('nope');
    });
  });
});

describe('edge cases', () => {
  describe('actionlint', () => {
    it('reports nothing for the eval workflow when the eval integration is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['evals-manual'];
      // ACT
      const problems = await lint(integrations, 'eval.yml');
      // ASSERT
      expect(problems).toEqual([]);
    });
  });
});
