import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { withAgentHarness } from './testing/agent-harness.ts';
import { hostPorts } from './testing/host-ports.ts';
import { workspaceAgent, type WorkspaceAgentOptions } from './workspace-agent.ts';

const scratch = mkdtempSync(path.join(tmpdir(), 'fake-agent-test-')) as AbsolutePath;
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const variables = { PATH: '/usr/bin:/bin', HOME: scratch };
const ports = hostPorts(variables);
const RECEIVER_PORT = 49_321;

const fakeAgent = (given: ReturnType<typeof hostPorts>, options: Omit<WorkspaceAgentOptions, 'agent'>) =>
  workspaceAgent(withAgentHarness(given), { ...options, agent: 'fake' });

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();

function repo(): { root: string; first: string; second: string } {
  const root = mkdtempSync(path.join(scratch, 'repo-'));
  git(root, 'init', '-q');
  mkdirSync(path.join(root, 'skills/refine'), { recursive: true });
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'skill-v1\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'one');
  const first = git(root, 'rev-parse', 'HEAD');
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'skill-v2\n');
  git(root, 'commit', '-q', '-am', 'two');
  return { root, first, second: git(root, 'rev-parse', 'HEAD') };
}

function fixture(): AbsolutePath {
  const dir = mkdtempSync(path.join(scratch, 'fixture-')) as AbsolutePath;
  writeFileSync(path.join(dir, 'NOTE.md'), 'a saved note\n');
  return dir;
}

describe('success cases', () => {
  it('installs the skill from the ref, copies the fixture, runs one message and returns output, tool calls and the files it wrote', async () => {
    // ARRANGE
    const { root, first } = repo();
    const agent = fakeAgent(ports, { repo: root as AbsolutePath, parent: scratch, receiverPort: RECEIVER_PORT });

    // ACT
    const result = await agent.run({ message: 'hello', skill: 'refine', ref: first, fixture: fixture() });

    // ASSERT
    expect(result).toMatchObject({
      output: 'skill=skill-v1 note=a saved note msg=hello',
      toolCalls: [{ name: 'Write', input: { file_path: 'out/result.md' } }],
      exitCode: 0,
      timedOut: false,
    });
    expect(result.files).toEqual({ 'out/result.md': 'written by the fake cli\n' });
  });

  it('passes the traceparent to the CLI as TRACEPARENT and tags its spans with the run id', async () => {
    // ARRANGE
    const { root, second } = repo();
    const log = path.join(scratch, 'calls.log');
    const traceparent = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';
    const runId = 'a1b2c3d4';
    const agent = fakeAgent(hostPorts({ ...variables, FAKE_CLI_LOG: log }), {
      repo: root as AbsolutePath,
      parent: scratch,
      runId,
      receiverPort: RECEIVER_PORT,
    });

    // ACT
    await agent.run({ message: 'hi', skill: 'refine', ref: second, traceparent });

    // ASSERT
    expect(readFileSync(log, 'utf8')).toContain(`|${traceparent}|eval.run_id=${runId}`);
  });

  it('hands the CLI the trace-content flag only when the agent option asks for it', async () => {
    // ARRANGE
    const { root, second } = repo();
    const log = path.join(scratch, 'content.log');
    const traceparent = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';
    const agentWith = (traceContent: boolean) =>
      fakeAgent(hostPorts({ ...variables, FAKE_CLI_LOG: log }), {
        repo: root as AbsolutePath,
        parent: scratch,
        runId: 'a1b2c3d4',
        receiverPort: RECEIVER_PORT,
        traceContent,
      });

    // ACT
    await agentWith(true).run({ message: 'hi', skill: 'refine', ref: second, traceparent });
    await agentWith(false).run({ message: 'hi', skill: 'refine', ref: second, traceparent });

    // ASSERT
    const fields = readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split('|')[3]);
    expect(fields).toEqual(['1', '0']);
  });
});

describe('failure cases', () => {
  it('refuses a ref that does not hold the skill, naming the skill and the ref', async () => {
    // ARRANGE
    const { root } = repo();

    const refusal = /cannot install missing at HEAD/;

    // ACT
    const run = fakeAgent(ports, { repo: root as AbsolutePath, parent: scratch, receiverPort: RECEIVER_PORT }).run({
      message: 'hi',
      skill: 'missing',
      ref: 'HEAD',
    });

    // ASSERT
    await expect(run).rejects.toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('runs a case with no fixture, so the CLI finds no note', async () => {
    // ARRANGE
    const { root, second } = repo();
    const expected = 'skill=skill-v2 note=none msg=hi';

    // ACT
    const result = await fakeAgent(ports, {
      repo: root as AbsolutePath,
      parent: scratch,
      receiverPort: RECEIVER_PORT,
    }).run({
      message: 'hi',
      skill: 'refine',
      ref: second,
    });

    // ASSERT
    expect(result.output).toBe(expected);
  });
});
