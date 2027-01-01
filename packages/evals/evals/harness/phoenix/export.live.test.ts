import { readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { readRun } from '../promptfoo/results-reader.ts';
import { cliRunner, hostPorts } from '../testing/host-ports.ts';
import { PHOENIX_URL } from './loopback.pure.ts';

const PROJECT = 'fake-cli';
const repoRoot = path.resolve(import.meta.dirname, '../../..');
const results = path.join(repoRoot, 'evals/harness/smoke/results');
const hancrafted = cliRunner({ node: process.execPath, main: path.resolve(repoRoot, '../cli/src/main.ts') });
const { fs } = hostPorts({});
const childEnvironment = {
  PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
  HOME: homedir(),
  TMPDIR: tmpdir(),
};

interface PhoenixSpan {
  readonly name: string;
  readonly parent_id: string | null;
  readonly context: { readonly trace_id: string; readonly span_id: string };
  readonly attributes: Readonly<Record<string, unknown>>;
}

const projectExists = async (): Promise<boolean> =>
  (await fetch(`${PHOENIX_URL}/v1/projects/${PROJECT}`)).status !== 404;

async function phoenixSpans(): Promise<PhoenixSpan[]> {
  const response = await fetch(`${PHOENIX_URL}/v1/projects/${PROJECT}/spans?limit=100`);
  return response.ok ? ((await response.json()) as { data: PhoenixSpan[] }).data : [];
}

let createdProject = false;
let createdRun: string | undefined;
afterAll(async () => {
  if (createdProject) await fetch(`${PHOENIX_URL}/v1/projects/${PROJECT}`, { method: 'DELETE' });
  if (createdRun !== undefined) rmSync(path.join(results, createdRun), { recursive: true, force: true });
});

const exportRun = (...args: string[]) =>
  hancrafted(['evals', 'export', ...args], { cwd: repoRoot, variables: childEnvironment });

describe('success cases', () => {
  it('shows the stored run traces in a Phoenix project named for the skill, the CLI span under its provider span', async () => {
    // ARRANGE
    expect(await projectExists(), `${PROJECT} is already a Phoenix project; remove it first`).toBe(false);
    const before = new Set(readdirSync(results));
    const run = await hancrafted(['evals', PROJECT], { cwd: repoRoot, variables: childEnvironment });
    expect(run.code, run.stdout + run.stderr).toBe(0);
    createdRun = readdirSync(results).find((name) => !before.has(name)) ?? '';
    const traceIds = readRun(fs, path.join(results, createdRun, 'promptfoo.json') as AbsolutePath).rows.flatMap(
      (row) => row.traceId ?? [],
    );
    const phoenixWaitMilliseconds = 30_000;

    // ACT
    createdProject = true;
    const exported = await exportRun(PROJECT, createdRun);

    // ASSERT
    expect(exported.code, exported.stdout + exported.stderr).toBe(0);
    await expect
      .poll(async () => (await phoenixSpans()).map((span) => span.context.trace_id), {
        timeout: phoenixWaitMilliseconds,
      })
      .toEqual(expect.arrayContaining(traceIds));
    const spans = await phoenixSpans();
    const provider = spans.find((span) => span.name === 'fake');
    const cli = spans.find((span) => span.name === 'fake_cli.interaction');
    expect(cli?.parent_id).toBe(provider?.context.span_id);
    expect(JSON.stringify(provider?.attributes)).toContain('input.value');
  });
});
