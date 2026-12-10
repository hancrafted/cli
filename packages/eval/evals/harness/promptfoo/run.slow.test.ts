import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const results = path.join(repoRoot, 'evals/skills/fake-cli/results');
mkdirSync(results, { recursive: true });
const before = new Set(readdirSync(results));
const environment = { ...process.env, EVALS_LIVE: undefined };
const created = (): string[] => readdirSync(results).filter((name) => !before.has(name));

afterAll(() => {
  for (const name of created()) rmSync(path.join(results, name), { recursive: true, force: true });
});

interface Row {
  traceId: string;
}
interface StoredSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  attributes: Record<string, unknown>;
}

describe('npm run evals -- fake-cli', () => {
  it('passes without EVALS_LIVE and writes the run under results/<timestamp>-<run id>/', () => {
    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: environment,
      encoding: 'utf8',
    });

    // ASSERT
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const [folder] = created();
    expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/);
    const saved = JSON.parse(readFileSync(path.join(results, folder ?? '', 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject({ successes: 1, failures: 0, errors: 0 });
  });

  it('stores each row trace in traces.json, matched by traceId, with the CLI spans under the provider span and tagged with the run id', () => {
    // ARRANGE
    const runIdPattern = /-([0-9a-f]{8})$/;

    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: environment,
      encoding: 'utf8',
    });

    // ASSERT
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const folder = created().at(-1) ?? '';
    const runId = runIdPattern.exec(folder)?.[1];
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    const rows: Row[] = saved.results.results;
    const stored = JSON.parse(readFileSync(path.join(results, folder, 'traces.json'), 'utf8'));
    const spans: StoredSpan[] = stored.spans;
    expect(stored.runId).toBe(runId);
    expect(rows).not.toHaveLength(0);
    for (const row of rows) {
      const rowSpans = spans.filter((span) => span.traceId === row.traceId);
      const provider = rowSpans.find((span) => span.attributes['promptfoo.span.role'] === 'target');
      const cli = rowSpans.filter((span) => span.attributes['eval.run_id'] === runId);
      expect(provider, 'the row has a promptfoo provider span').toBeDefined();
      expect(cli.length).toBeGreaterThanOrEqual(1);
      expect(cli.map((span) => span.parentSpanId)).toEqual(cli.map(() => provider?.spanId));
    }
  });

  it('fails when a case fails, so a run is a real check', () => {
    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: { ...environment, FAKE_CLI_REPLY: 'nothing useful' },
      encoding: 'utf8',
    });

    // ASSERT
    // promptfoo's exit code for a run with failed rows
    expect(run.status, run.stdout + run.stderr).toBe(100);
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    const failed: Row[] = saved.results.results.filter((row: { success: boolean }) => !row.success);
    const stored = JSON.parse(readFileSync(path.join(results, folder, 'traces.json'), 'utf8'));
    expect(failed).toHaveLength(1);
    expect(stored.spans.map((span: StoredSpan) => span.traceId)).toContain(failed[0]?.traceId);
  });

  it('errors the row of a run whose CLI exits non-zero, so a negative grader cannot pass on nothing', () => {
    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: { ...environment, FAKE_CLI_EXIT: '1' },
      encoding: 'utf8',
    });

    // ASSERT
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject({ successes: 0, errors: 1 });
    expect(JSON.stringify(saved.results.results)).toContain('run failed: exit 1');
    expect(run.status, run.stdout + run.stderr).not.toBe(0);
  });
});
