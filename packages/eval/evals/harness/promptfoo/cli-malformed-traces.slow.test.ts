import { execFileSync, spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const cli = path.resolve(import.meta.dirname, 'cli.ts');
const SKILL = 'probe';
const row = { success: true, response: { output: 'ok' }, testCase: { metadata: { id: 'P01' } } };
const wellFormed = { results: { results: [row] }, traces: [{ traceId: 't1', spans: [{ spanId: 's1', name: 'x' }] }] };
const malformed = { results: { results: [row] }, traces: [{ traceId: 't1', spans: 'not a list' }] };

const stub = (saved: unknown): string => `#!/bin/bash
while [ "$#" -gt 0 ]; do [ "$1" = "--output" ] && output="$2"; shift; done
cat > "$output" <<'JSON'
${JSON.stringify(saved)}
JSON
`;
const silentStub = '#!/bin/bash\nexit 0\n';

const scratch = mkdtempSync(path.join(tmpdir(), 'evals-cli-order-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

interface Probe {
  readonly result: SpawnSyncReturns<string>;
  readonly folder: string;
}

function probe(name: string, promptfoo: string): Probe {
  const repo = path.join(scratch, name);
  mkdirSync(path.join(repo, 'evals/skills', SKILL), { recursive: true });
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
  git('init', '--quiet');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '--allow-empty', '-m', 'root');
  writeFileSync(path.join(repo, 'evals/skills', SKILL, 'promptfooconfig.yaml'), 'prompts: []\n');
  mkdirSync(path.join(repo, 'node_modules/.bin'), { recursive: true });
  const binary = path.join(repo, 'node_modules/.bin/promptfoo');
  writeFileSync(binary, promptfoo);
  chmodSync(binary, 0o755);
  const env = { PATH: `${path.dirname(process.execPath)}:/bin:/usr/bin` };
  const result = spawnSync('node', [cli, SKILL], { cwd: repo, env, encoding: 'utf8' });
  const results = path.join(repo, 'evals/skills', SKILL, 'results');
  const [name1 = ''] = existsSync(results) ? readdirSync(results) : [];
  return { result, folder: path.join(results, name1) };
}

let good: Probe;
let bad: Probe;
let silent: Probe;
beforeAll(() => {
  good = probe('good', stub(wellFormed));
  bad = probe('bad', stub(malformed));
  silent = probe('silent', silentStub);
});

describe('success cases', () => {
  it('writes report.md and traces.json for a run with well-formed traces', () => {
    // ARRANGE
    const { result, folder } = good;

    // ACT
    const written = [existsSync(path.join(folder, 'report.md')), existsSync(path.join(folder, 'traces.json'))];

    // ASSERT
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(written).toEqual([true, true]);
  });
});

describe('failure cases', () => {
  it('still writes report.md when the saved traces are malformed, and then fails on them', () => {
    // ARRANGE
    const { result, folder } = bad;

    // ACT
    const reportWritten = existsSync(path.join(folder, 'report.md'));

    // ASSERT
    expect(reportWritten, result.stdout + result.stderr).toBe(true);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('traceId or spans');
  });
});

describe('edge cases', () => {
  it('writes neither file when promptfoo saved no output', () => {
    // ARRANGE
    const { folder } = silent;

    // ACT
    const written = [existsSync(path.join(folder, 'report.md')), existsSync(path.join(folder, 'traces.json'))];

    // ASSERT
    expect(written).toEqual([false, false]);
  });
});
