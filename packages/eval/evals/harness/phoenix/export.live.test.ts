import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PHOENIX_URL } from './loopback.pure.ts';

// AC-7: a stored run reaches a local Phoenix. Opt in with EVALS_LIVE=1 and start Phoenix first (evals/harness/phoenix/phoenix.sh start).
const LIVE = process.env.EVALS_LIVE === '1';
const PROJECT = 'fake-cli';
const repoRoot = path.resolve(import.meta.dirname, '../../..');
const results = path.join(repoRoot, 'evals/skills', PROJECT, 'results');
const environment = { ...process.env, EVALS_LIVE: undefined };

interface PhoenixSpan {
  readonly name: string;
  readonly parent_id: string | null;
  readonly context: { readonly trace_id: string; readonly span_id: string };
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
  // Only a project this test created is removed; one that was already there is left alone.
  if (createdProject) await fetch(`${PHOENIX_URL}/v1/projects/${PROJECT}`, { method: 'DELETE' });
  if (createdRun !== undefined) rmSync(path.join(results, createdRun), { recursive: true, force: true });
});

describe.skipIf(!LIVE)('npm run evals:export -- <skill> <run> with Phoenix on loopback', () => {
  it('shows the stored run traces in a Phoenix project named for the skill, the CLI span under its provider span', async () => {
    // ARRANGE
    expect(await projectExists(), `${PROJECT} is already a Phoenix project; remove it first`).toBe(false);
    const before = new Set(readdirSync(results));
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', PROJECT], {
      cwd: repoRoot,
      env: environment,
      encoding: 'utf8',
    });
    expect(run.status, run.stdout + run.stderr).toBe(0);
    createdRun = readdirSync(results).find((name) => !before.has(name)) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, createdRun, 'promptfoo.json'), 'utf8'));
    const traceIds: string[] = saved.results.results.map((row: { traceId: string }) => row.traceId);

    // ACT
    createdProject = true;
    const exported = spawnSync('node', ['evals/harness/phoenix/export.ts', PROJECT, createdRun], {
      cwd: repoRoot,
      encoding: 'utf8',
    });

    // ASSERT
    expect(exported.status, exported.stdout + exported.stderr).toBe(0);
    await expect
      .poll(async () => (await phoenixSpans()).map((span) => span.context.trace_id), { timeout: 30_000 })
      .toEqual(expect.arrayContaining(traceIds));
    const spans = await phoenixSpans();
    const provider = spans.find((span) => span.name === 'fake');
    const cli = spans.find((span) => span.name === 'fake_cli.interaction');
    expect(cli?.parent_id).toBe(provider?.context.span_id);
  });
});
