import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach } from 'vitest';
import { parse } from 'yaml';

import type { Answers, IntegrationId } from '../../plan/plan.types.ts';
import { GREENFIELD, recordingPorts, runHarness, SILENT } from '../../testing.ts';
import type { Step, Workflow } from './generated-ci-modules.types.ts';

export const assets = treeAssets(sourceTreeRoot());

export let cwd: AbsolutePath;

export async function generate(integrations: IntegrationId[]): Promise<string[]> {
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

export const read = (path: string): string => readFileSync(join(cwd, path), 'utf8');

export const workflow = (path: string): Workflow => parse(read(path)) as Workflow;

export const jobSteps = (flow: Workflow): Step[] => Object.values(flow.jobs).flatMap((job) => job.steps);

export function startEachTestInEmptyFolder(): void {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'harness-ci-modules-')) as AbsolutePath;
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });
}
