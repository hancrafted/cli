import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fullPreset } from '../plan/preset.pure.ts';
import type { IntegrationId } from '../plan/plan.types.ts';
import { GREENFIELD, SILENT, recordingPorts, runHarness } from '../testing.ts';

const assets = treeAssets(sourceTreeRoot());

const WORKFLOW_MODULES: Record<string, string> = {
  'github-ci': 'ci.yml',
  nightly: 'nightly.yml',
  trivy: 'security.yml',
  'eval-manual': 'eval.yml',
};

let cwd: AbsolutePath;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-actionlint-')) as AbsolutePath;
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function lint(integrations: IntegrationId[], file: string) {
  const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
  await runHarness(ports, { integrations }, { cwd, facts: GREENFIELD });
  return spawnSync('actionlint', ['-no-color', join(cwd, '.github/workflows', file)], { encoding: 'utf8' });
}

describe('success cases', () => {
  describe('actionlint', () => {
    it('is installed', () => {
      // ARRANGE
      const args = ['-version'];
      // ACT
      const result = spawnSync('actionlint', args, { encoding: 'utf8' });
      // ASSERT
      expect(result.status).toBe(0);
    });

    it.each(Object.entries(WORKFLOW_MODULES))('reports nothing for the %s module (%s)', async (id, file) => {
      // ARRANGE
      const integrations = [...fullPreset().integrations.filter((candidate) => candidate !== id), id as IntegrationId];
      // ACT
      const result = await lint(integrations, file);
      // ASSERT
      expect(result.stdout).toBe('');
      expect(result.status).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('actionlint', () => {
    it('reports a workflow whose job needs a job that does not exist', async () => {
      // ARRANGE
      const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
      await runHarness(ports, { integrations: ['github-ci'] }, { cwd, facts: GREENFIELD });
      const path = join(cwd, '.github/workflows/ci.yml');
      writeFileSync(path, readFileSync(path, 'utf8').replace('needs: [static, unit, build]', 'needs: [static, nope]'));
      // ACT
      const result = spawnSync('actionlint', ['-no-color', path], { encoding: 'utf8' });
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('nope');
    });
  });
});

describe('edge cases', () => {
  describe('actionlint', () => {
    it('reports nothing for the eval workflow when the eval integration is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['eval-manual'];
      // ACT
      const result = await lint(integrations, 'eval.yml');
      // ASSERT
      expect(result.stdout).toBe('');
    });
  });
});
