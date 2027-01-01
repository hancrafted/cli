import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { ProcessResult } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliRunner } from '../testing/host-ports.ts';
import { PROMPTFOO_BUILT_AGAINST } from './promptfoo-version.pure.ts';

const hancrafted = cliRunner({
  node: process.execPath,
  main: path.resolve(import.meta.dirname, '../../../../cli/src/main.ts'),
});
const SKILL = 'probe';
const row = { success: true, response: { output: 'ok' }, testCase: { metadata: { id: 'P01' } } };
const wellFormed = { results: { results: [row] }, traces: [{ traceId: 't1', spans: [{ spanId: 's1', name: 'x' }] }] };
const malformed = { results: { results: [row] }, traces: [{ traceId: 't1', spans: 'not a list' }] };

const VERSION_GUARD = `[ "$1" = "--version" ] && echo ${PROMPTFOO_BUILT_AGAINST} && exit 0\n`;

const stub = (saved: unknown): string => `#!/bin/bash
${VERSION_GUARD}while [ "$#" -gt 0 ]; do [ "$1" = "--output" ] && output="$2"; shift; done
cat > "$output" <<'JSON'
${JSON.stringify(saved)}
JSON
`;
const silentStub = `#!/bin/bash\n${VERSION_GUARD}exit 0\n`;
const SEEN_WHILE_RUNNING = 'seen-while-promptfoo-runs.txt';
const terminatingStub = `#!/bin/bash\n${VERSION_GUARD}kill -TERM $PPID\nsleep 1\nls evals/skills/${SKILL} > ${SEEN_WHILE_RUNNING}\nexit 0\n`;

const scratch = mkdtempSync(path.join(tmpdir(), 'evals-cli-order-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

interface Probe {
  readonly result: ProcessResult;
  readonly folder: string;
}

async function probe(name: string, promptfoo: string): Promise<Probe> {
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
  const variables = { PATH: `${path.dirname(process.execPath)}:/bin:/usr/bin` };
  const result = await hancrafted(['evals', SKILL], { cwd: repo, variables });
  const results = path.join(repo, 'evals/skills', SKILL, 'results');
  const [name1 = ''] = existsSync(results) ? readdirSync(results) : [];
  return { result, folder: path.join(results, name1) };
}

let good: Probe;
let bad: Probe;
let silent: Probe;
let terminated: Probe;
beforeAll(async () => {
  good = await probe('good', stub(wellFormed));
  bad = await probe('bad', stub(malformed));
  silent = await probe('silent', silentStub);
  terminated = await probe('terminated', terminatingStub);
});

describe('success cases', () => {
  it('writes report.md and traces.json for a run with well-formed traces', () => {
    // ARRANGE
    const { result, folder } = good;

    // ACT
    const written = [existsSync(path.join(folder, 'report.md')), existsSync(path.join(folder, 'traces.json'))];

    // ASSERT
    expect(result.code, result.stdout + result.stderr).toBe(0);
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
    expect(result.code).toBe(3);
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

  it('removes the run config it wrote beside the suite once promptfoo is done', () => {
    // ARRANGE
    const skillFolder = path.join(scratch, 'good/evals/skills', SKILL);

    // ACT
    const leftovers = readdirSync(skillFolder).filter((name) => name.startsWith('promptfooconfig.run-'));

    // ASSERT
    expect(leftovers).toEqual([]);
  });

  it('removes the run config at the signal, before promptfoo exits, and exits 143 when the run is terminated', () => {
    // ARRANGE
    const repo = path.join(scratch, 'terminated');
    const { result } = terminated;
    const exitOnTerminate = 143;

    // ACT
    const seen = readFileSync(path.join(repo, SEEN_WHILE_RUNNING), 'utf8').split('\n');
    const leftovers = readdirSync(path.join(repo, 'evals/skills', SKILL));

    // ASSERT
    expect(seen.filter((name) => name.startsWith('promptfooconfig.run-'))).toEqual([]);
    expect(leftovers.filter((name) => name.startsWith('promptfooconfig.run-'))).toEqual([]);
    expect(result.code, result.stdout + result.stderr).toBe(exitOnTerminate);
  });
});
