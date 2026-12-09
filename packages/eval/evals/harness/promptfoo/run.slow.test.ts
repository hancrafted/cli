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
