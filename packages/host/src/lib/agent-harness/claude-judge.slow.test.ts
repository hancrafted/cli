import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { claudeJudgeArgs } from './claude.pure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';
import { hostPorts } from './variable-ports.impure.ts';

const FAILING_EXIT = 3;
const PATH = '/bin:/usr/bin';
const PROMPT = 'grade this';
const MODEL = 'sonnet';
const ports = hostPorts({ PATH, GIT_DIR: '/outer/.git', CLAUDECODE: '1', KEPT: 'yes' });

const stubScript = (body: string): string => `#!/bin/bash\n${body}\n`;
let folder = '';
let reporter = '';
let failer = '';

beforeAll(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'evals-judge-stub-'));
  reporter = path.join(folder, 'reporter.sh');
  writeFileSync(
    reporter,
    stubScript('echo "$PWD"; echo "${GIT_DIR-unset}|${CLAUDECODE-unset}|$KEPT"; printf "%s\\n" "$@"'),
  );
  failer = path.join(folder, 'failer.sh');
  writeFileSync(failer, stubScript(`pwd; exit ${FAILING_EXIT}`));
  chmodSync(failer, 0o755);
  chmodSync(reporter, 0o755);
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const askJudge = (binary: string, model?: string) =>
  hostAgentHarness(ports, { binaries: { claude: binary } }).ask({ agent: 'claude', message: PROMPT, model });

describe('success cases', () => {
  it('runs the judge CLI with the judge args, a git-free environment and a temp folder it removes afterwards', async () => {
    // ARRANGE
    const expectedArgs = claudeJudgeArgs(PROMPT, MODEL);

    // ACT
    const result = await askJudge(reporter, MODEL);

    // ASSERT
    const [cwd = '', inherited, ...args] = result.output.trimEnd().split('\n');
    expect(inherited).toBe('unset|unset|yes');
    expect(args).toEqual(expectedArgs);
    expect(path.basename(cwd)).toMatch(/^evals-judge-/);
    expect(existsSync(cwd)).toBe(false);
  });
});

describe('edge cases', () => {
  it('removes its temp folder and reports the exit code when the judge CLI fails', async () => {
    // ARRANGE
    const binary = failer;

    // ACT
    const result = await askJudge(binary);

    // ASSERT
    expect(result.exitCode).toBe(FAILING_EXIT);
    expect(existsSync(result.output.trim())).toBe(false);
  });
});
