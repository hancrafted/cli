import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach } from 'vitest';

import { apply } from '../../apply/apply.impure.ts';
import { assertCanApply } from '../../detect/guard.pure.ts';
import { planHarness } from '../../plan/plan-harness.impure.ts';
import type { Action, Answers } from '../../plan/plan.types.ts';
import { GREENFIELD, recordingPorts } from '../../testing.ts';
import type { Detector, PkgShape, RunOpts } from './greenfield-project.types.ts';

export const greenfield: Detector = async () => GREENFIELD;

const assets = treeAssets(sourceTreeRoot());

export let cwd: AbsolutePath;

export let calls: ProcessRequest[];

let onRun: ((request: ProcessRequest) => void) | undefined;

export const ports = () =>
  recordingPorts(nodePorts(assets), calls, (request) => {
    onRun?.(request);
    return undefined;
  });

export async function run(answers: Answers, opts: RunOpts = {}): Promise<{ actions: Action[]; notices: string[] }> {
  const detector = opts.detect ?? greenfield;
  const facts = await detector(cwd);
  assertCanApply(facts);
  const actions = planHarness(ports(), cwd, { answers, facts, version: '0.2.0' });
  const { notices } = await apply(actions, {
    ports: ports(),
    cwd,
    defaultBranch: facts.defaultBranch,
    interrupted: () => false,
    log: () => undefined,
  });
  return { actions, notices };
}

export const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');

export const has = (relative: string): boolean => existsSync(join(cwd, relative));

export const readPkg = (): PkgShape => JSON.parse(read('package.json')) as PkgShape;

export const npmInstall = (): ProcessRequest | undefined =>
  calls.find((c) => c.command === 'npm' && c.args[0] === 'install');

export const FULL: Answers = {
  integrations: ['archgate', 'oxlint', 'oxfmt', 'vitest', 'knip', 'fallow', 'verify', 'husky', 'trivy'],
  oxlint: { rules: ['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines'] },
  husky: { hooks: ['pre-commit', 'pre-push'] },
};

export function whenCommandRuns(respond: (request: ProcessRequest) => void): void {
  onRun = respond;
}

export function startEachTestInEmptyFolder(): void {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), 'harness-')) as AbsolutePath;
    calls = [];
    onRun = undefined;
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });
}
