import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach } from 'vitest';
import { parse } from 'yaml';

import type { Answers, CiBinary, IntegrationId } from '../../plan/plan.types.ts';
import { GREENFIELD, recordingPorts, runHarness, SILENT } from '../../testing.ts';
import type { Workflow } from './generated-ci-binary.types.ts';

const assets = treeAssets(sourceTreeRoot());

const MODULES: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation', 'github-ci', 'nightly', 'evals-manual'];

export let cwd: AbsolutePath;

export async function generate(ciBinary: CiBinary | undefined, integrations: IntegrationId[] = MODULES): Promise<void> {
  const answers: Answers = { integrations, ...(ciBinary === undefined ? {} : { ciBinary }) };
  const ports = recordingPorts(nodePorts(assets), [], () => SILENT);
  await runHarness(ports, answers, { cwd, facts: GREENFIELD });
}

export const text = (file: string): string => readFileSync(join(cwd, '.github/workflows', file), 'utf8');

export const flow = (file: string): Workflow => parse(text(file)) as Workflow;

export const CONSUMERS: Record<string, string[]> = {
  'ci.yml': ['changes', 'static', 'unit', 'build'],
  'nightly.yml': ['slow', 'mutation'],
  'eval.yml': ['eval'],
};

export function startEachTestInEmptyFolder(): void {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'harness-ci-binary-')) as AbsolutePath;
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });
}
