import { type SpawnSyncReturns, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const results = path.join(repoRoot, 'evals/skills/fake-cli/results');
mkdirSync(results, { recursive: true });
const before = new Set(readdirSync(results));
const childEnvironment = {
  PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
  HOME: homedir(),
  TMPDIR: tmpdir(),
};
const PROMPTFOO_EXIT_ROWS_FAILED = 100;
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

const skill = `regrade-probe-${process.pid}`;
const emptySkill = `regrade-empty-${process.pid}`;
const skillFolder = path.join(repoRoot, 'evals/skills', skill);
const emptySkillFolder = path.join(repoRoot, 'evals/skills', emptySkill);
const probeResults = path.join(skillFolder, 'results');
const invocations = path.join(skillFolder, 'cli-invocations.log');
const grader = path.join(skillFolder, 'graders/code/saw-note/grade.ts');

const runProbe = (args: string[], environment: Record<string, string> = {}, probe = skill) =>
  spawnSync('node', ['evals/harness/promptfoo/cli.ts', probe, ...args], {
    cwd: repoRoot,
    env: { ...childEnvironment, FAKE_CLI_LOG: invocations, ...environment },
    encoding: 'utf8',
  });
const probeFolders = (): string[] => (existsSync(probeResults) ? readdirSync(probeResults).sort() : []);
const cliCalls = (): number =>
  existsSync(invocations) ? readFileSync(invocations, 'utf8').split('\n').filter(Boolean).length : 0;
const probeSaved = (folder: string) =>
  JSON.parse(readFileSync(path.join(probeResults, folder, 'promptfoo.json'), 'utf8'));

const copyFakeCli = (folder: string): void => {
  cpSync(path.join(repoRoot, 'evals/skills/fake-cli'), folder, {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}results`),
  });
  const casesFile = path.join(folder, 'cases/echo/echo.json');
  const [noteSeen] = JSON.parse(readFileSync(casesFile, 'utf8'));
  writeFileSync(casesFile, JSON.stringify([noteSeen]));
};

interface Regrade {
  readonly scored: SpawnSyncReturns<string>;
  readonly regraded: SpawnSyncReturns<string>;
  readonly original: string;
  readonly folder: string;
  readonly callsAfterScoring: number;
  readonly callsAfterRegrade: number;
}

let regrade: Regrade;
beforeAll(() => {
  copyFakeCli(skillFolder);
  copyFakeCli(emptySkillFolder);
  const scored = runProbe([]);
  const callsAfterScoring = cliCalls();
  writeFileSync(grader, "export default () => ({ pass: false, score: 0, reason: 'stricter grader' });\n");
  const regraded = runProbe(['--regrade'], { FAKE_CLI_EXIT: '1' });
  const [original = '', folder = ''] = probeFolders();
  regrade = { scored, regraded, original, folder, callsAfterScoring, callsAfterRegrade: cliCalls() };
});
afterAll(() => {
  rmSync(emptySkillFolder, { recursive: true, force: true });
  rmSync(skillFolder, { recursive: true, force: true });
});

describe('failure cases', () => {
  it('refuses when no run exists to re-grade', () => {
    // ARRANGE
    const refusal = 'hold promptfoo.json';

    // ACT
    const attempt = runProbe(['--regrade'], {}, emptySkill);

    // ASSERT
    expect(attempt.status).toBe(1);
    expect(attempt.stderr).toContain(refusal);
  });

  it('fails when a case fails, so a run is a real check', () => {
    // ARRANGE
    const reply = 'nothing useful';

    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: { ...childEnvironment, FAKE_CLI_REPLY: reply },
      encoding: 'utf8',
    });

    // ASSERT
    expect(run.status, run.stdout + run.stderr).toBe(PROMPTFOO_EXIT_ROWS_FAILED);
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    const failed: Row[] = saved.results.results.filter((row: { success: boolean }) => !row.success);
    const stored = JSON.parse(readFileSync(path.join(results, folder, 'traces.json'), 'utf8'));
    expect(failed).toHaveLength(1);
    expect(stored.spans.map((span: StoredSpan) => span.traceId)).toContain(failed[0]?.traceId);
  });

  it('errors the row of a run whose CLI exits non-zero, so a negative grader cannot pass on nothing', () => {
    // ARRANGE
    const expectedStats = { successes: 0, errors: 2 };

    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: { ...childEnvironment, FAKE_CLI_EXIT: '1' },
      encoding: 'utf8',
    });

    // ASSERT
    const folder = created().at(-1) ?? '';
    const saved = JSON.parse(readFileSync(path.join(results, folder, 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject(expectedStats);
    expect(JSON.stringify(saved.results.results)).toContain('run failed: exit 1');
    expect(run.status, run.stdout + run.stderr).not.toBe(0);
  });
});

describe('success cases', () => {
  it('passes without EVALS_LIVE and writes the run under results/<timestamp>-<run id>/', () => {
    // ARRANGE
    const expectedStats = { successes: 2, failures: 0, errors: 0 };

    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: childEnvironment,
      encoding: 'utf8',
    });

    // ASSERT
    expect(run.status, run.stdout + run.stderr).toBe(0);
    const folder = created().at(-1);
    expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/);
    const saved = JSON.parse(readFileSync(path.join(results, folder ?? '', 'promptfoo.json'), 'utf8'));
    expect(saved.results.stats).toMatchObject(expectedStats);
    const report = readFileSync(path.join(results, folder ?? '', 'report.md'), 'utf8');
    expect(report).toContain('| fake | ECHO01 · note-seen');
    expect(report).toContain('pass@1 yes | pass^1 yes');
    expect(run.stdout).toContain('# Pass report');
  });

  it('stores each row trace in traces.json, matched by traceId, with the CLI spans under the provider span and tagged with the run id', () => {
    // ARRANGE
    const runIdPattern = /-([0-9a-f]{8})$/;

    // ACT
    const run = spawnSync('node', ['evals/harness/promptfoo/cli.ts', 'fake-cli'], {
      cwd: repoRoot,
      env: childEnvironment,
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

  it('re-scores the last run after a grader change without calling the CLI, and marks its rows', () => {
    // ARRANGE
    const { scored, regraded, original, folder, callsAfterScoring, callsAfterRegrade } = regrade;
    expect(scored.status, scored.stdout + scored.stderr).toBe(0);

    // ACT
    const output = probeSaved(folder);

    // ASSERT
    expect(regraded.status, regraded.stdout + regraded.stderr).toBe(PROMPTFOO_EXIT_ROWS_FAILED);
    expect(callsAfterScoring).toBe(1);
    expect(callsAfterRegrade).toBe(callsAfterScoring);
    expect(folder).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-[0-9a-f]{8}$/);
    expect(output.results.stats).toMatchObject({ successes: 0, failures: 1, errors: 0 });
    const [row] = output.results.results;
    expect(JSON.stringify(row.gradingResult)).toContain('stricter grader');
    expect(row.response.metadata.regradedFrom).toBe(original);
    expect(row.response.output).toBe(probeSaved(original).results.results[0].response.output);
    expect(output.config.tags).toMatchObject({ regradedFrom: original });
  });
});

describe('edge cases', () => {
  it('stores no CLI spans for a re-grade, which called none', () => {
    // ARRANGE
    const { folder } = regrade;
    const runId = folder.slice(-8);
    const stored = JSON.parse(readFileSync(path.join(probeResults, folder, 'traces.json'), 'utf8'));

    // ACT
    const fromCli = stored.spans.filter(
      (span: { attributes: Record<string, unknown> }) => span.attributes['eval.run_id'] === runId,
    );

    // ASSERT
    expect(fromCli).toHaveLength(0);
  });

  it('keeps the cache off without --regrade, so every scored run calls the CLI', () => {
    // ARRANGE
    const before = cliCalls();
    const scoredRuns = 2;

    // ACT
    for (let run = 0; run < scoredRuns; run += 1) runProbe([]);

    // ASSERT
    expect(cliCalls()).toBe(before + scoredRuns);
  });
});
