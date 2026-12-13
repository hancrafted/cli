import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PHOENIX_URL } from './loopback.pure.ts';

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
  if (createdProject) await fetch(`${PHOENIX_URL}/v1/projects/${PROJECT}`, { method: 'DELETE' });
  if (createdRun !== undefined) rmSync(path.join(results, createdRun), { recursive: true, force: true });
});

const exportRun = (...args: string[]) =>
  spawnSync('node', ['evals/harness/phoenix/export.ts', ...args], { cwd: repoRoot, encoding: 'utf8' });

describe('success cases', () => {
  it.skipIf(!LIVE)(
    'shows the stored run traces in a Phoenix project named for the skill, the CLI span under its provider span',
    async () => {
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
      const phoenixWaitMilliseconds = 30_000;

      // ACT
      createdProject = true;
      const exported = exportRun(PROJECT, createdRun);

      // ASSERT
      expect(exported.status, exported.stdout + exported.stderr).toBe(0);
      await expect
        .poll(async () => (await phoenixSpans()).map((span) => span.context.trace_id), {
          timeout: phoenixWaitMilliseconds,
        })
        .toEqual(expect.arrayContaining(traceIds));
      const spans = await phoenixSpans();
      const provider = spans.find((span) => span.name === 'fake');
      const cli = spans.find((span) => span.name === 'fake_cli.interaction');
      expect(cli?.parent_id).toBe(provider?.context.span_id);
    },
  );
});

describe('failure cases', () => {
  it.skipIf(!LIVE)('refuses a run the skill has no results folder for, naming the run', () => {
    // ARRANGE
    const missingRun = 'ffffffff';

    // ACT
    const exported = exportRun(PROJECT, missingRun);

    // ASSERT
    expect(exported.status).not.toBe(0);
    expect(exported.stderr).toContain(`no results folder for run ${missingRun}`);
  });
});

describe('edge cases', () => {
  it.skipIf(!LIVE)('refuses a skill with no runs when no run is named, naming its results folder', () => {
    // ARRANGE
    const skill = 'no-such-skill';

    // ACT
    const exported = exportRun(skill);

    // ASSERT
    expect(exported.status).not.toBe(0);
    expect(exported.stderr).toContain(`no runs in ${path.join(repoRoot, 'evals/skills', skill, 'results')}`);
  });
});
