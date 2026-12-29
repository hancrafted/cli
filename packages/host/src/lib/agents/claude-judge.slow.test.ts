import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hostPorts } from './variable-ports.impure.ts';
import { claudeJudgeArgs } from './claude.pure.ts';
import { runClaudeJudge } from './judge.impure.ts';

const FAILING_EXIT = 3;
const PATH = '/bin:/usr/bin';
const PROMPT = 'grade this';
const MODEL = 'sonnet';
const ports = hostPorts({ PATH, GIT_DIR: '/outer/.git', CLAUDECODE: '1', KEPT: 'yes' });

const stubScript = (body: string): string => `#!/bin/bash\n${body}\n`;
let folder = '';
let reporter = '';
let sleeper = '';
let failer = '';

beforeAll(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'evals-judge-stub-'));
  reporter = path.join(folder, 'reporter.sh');
  sleeper = path.join(folder, 'sleeper.sh');
  writeFileSync(
    reporter,
    stubScript('echo "$PWD"; echo "${GIT_DIR-unset}|${CLAUDECODE-unset}|$KEPT"; printf "%s\\n" "$@"'),
  );
  writeFileSync(sleeper, stubScript('sleep 30'));
  failer = path.join(folder, 'failer.sh');
  writeFileSync(failer, stubScript(`pwd; exit ${FAILING_EXIT}`));
  chmodSync(failer, 0o755);
  chmodSync(reporter, 0o755);
  chmodSync(sleeper, 0o755);
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe('success cases', () => {
  it('runs the judge CLI with the judge args, a git-free environment and a temp folder it removes afterwards', async () => {
    // ARRANGE
    const expectedArgs = claudeJudgeArgs(PROMPT, MODEL);

    // ACT
    const result = await runClaudeJudge(ports, PROMPT, { binary: reporter, model: MODEL });

    // ASSERT
    const [cwd = '', inherited, ...args] = result.stdout.trimEnd().split('\n');
    expect(inherited).toBe('unset|unset|yes');
    expect(args).toEqual(expectedArgs);
    expect(path.basename(cwd)).toMatch(/^evals-judge-/);
    expect(existsSync(cwd)).toBe(false);
  });
});

describe('failure cases', () => {
  it('stops a judge that overruns its timeout and reports it', async () => {
    // ARRANGE
    const options = { binary: sleeper, timeoutMilliseconds: 100 };

    // ACT
    const result = await runClaudeJudge(ports, PROMPT, options);

    // ASSERT
    expect(result.timedOut).toBe(true);
  });
});

describe('edge cases', () => {
  it('removes its temp folder and reports the exit code when the judge CLI fails', async () => {
    // ARRANGE
    const options = { binary: failer };

    // ACT
    const result = await runClaudeJudge(ports, PROMPT, options);

    // ASSERT
    expect(result.exitCode).toBe(FAILING_EXIT);
    expect(existsSync(result.stdout.trim())).toBe(false);
  });
});
