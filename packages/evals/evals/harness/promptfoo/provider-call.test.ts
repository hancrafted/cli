import path from 'node:path';

import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { withAgentHarness } from '../testing/agent-harness.ts';
import { answerProviderCall } from './provider-call.ts';
import { parseProviderCall, type ProviderCall } from './shim-protocol.pure.ts';

const TRACEPARENT = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';
const COPILOT_REPLY = [
  { type: 'assistant.message', data: { content: 'done' } },
  { type: 'result', exitCode: 0 },
]
  .map((event) => JSON.stringify(event))
  .join('\n');
const SILENT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const callFor = (agent: string, traceContent: boolean | undefined): ProviderCall => ({
  run: {
    repo: '/repo',
    skillFolder: '/repo/evals/skills/refine',
    ref: 'HEAD',
    runId: 'a1b2c3d4',
    receiverPort: 49_321,
    self: [],
    ...(traceContent === undefined ? {} : { traceContent }),
  },
  options: { config: { agent } },
  prompt: 'hi',
  context: { traceparent: TRACEPARENT },
  occurrence: 0,
});

async function childEnvironment(agent: string, traceContent: boolean | undefined) {
  const ports = memoryPorts({
    variables: { PATH: '/usr/bin' },
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      return SILENT;
    },
  });
  const settings = { live: true, claudeBinary: 'claude', copilotBinary: 'copilot' };
  await answerProviderCall(withAgentHarness(ports, settings), {
    call: callFor(agent, traceContent),
    leaseEnvironment: {},
  });
  const launched = ports.ran().filter((request) => request.command === agent);
  expect(launched).toHaveLength(1);
  return launched[0]?.environment as Record<string, string>;
}

const PROBE_FILE = '/repo/evals/skills/refine/fixtures/note/NOTE.md';
const STORED_RUN = '/repo/evals/skills/refine/results/2026-old/promptfoo.json';

async function runThatDeletesAndCommits() {
  let commit = 'aaa';
  const ports = memoryPorts({
    files: { [PROBE_FILE]: 'a saved note\n' },
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      if (request.command === 'copilot') {
        files.remove(`${request.cwd}/NOTE.md`);
        commit = 'bbb';
        return { ...SILENT, stdout: COPILOT_REPLY };
      }
      return request.args[0] === 'for-each-ref' ? { ...SILENT, stdout: `refs/heads/main ${commit}\n` } : SILENT;
    },
  });
  const call = { ...callFor('copilot', false), context: { vars: { fixture: 'note' } } };
  const result = await answerProviderCall(withAgentHarness(ports, { live: true, copilotBinary: 'copilot' }), {
    call,
    leaseEnvironment: {},
  });
  return { ports, call, result };
}

describe('success cases', () => {
  it('reports the files the run deleted and the refs it moved in the row metadata', async () => {
    // ARRANGE
    const expected = { files: {}, removedFiles: ['NOTE.md'], changedRefs: ['refs/heads/main'] };

    // ACT
    const { result } = await runThatDeletesAndCommits();

    // ASSERT
    expect(result).toMatchObject({ output: 'done', metadata: expected });
  });

  it('hands a re-grade the deleted files and changed refs the scored run stored', async () => {
    // ARRANGE
    const { ports, call, result } = await runThatDeletesAndCommits();
    const row = { provider: { id: 'agent:copilot' }, prompt: { raw: call.prompt }, vars: call.context.vars };
    const saved = JSON.stringify({ results: { results: [{ ...row, response: result }] } });
    ports.fs.makeDirectory(path.dirname(STORED_RUN) as AbsolutePath, false);
    ports.fs.write(STORED_RUN as AbsolutePath, saved);
    const expected = { removedFiles: ['NOTE.md'], changedRefs: ['refs/heads/main'], regradedFrom: '2026-old' };

    // ACT
    const regraded = await answerProviderCall(withAgentHarness(ports, { live: false }), {
      call: { ...call, run: { ...call.run, regradeFrom: STORED_RUN } },
      leaseEnvironment: {},
    });

    // ASSERT
    expect(regraded).toMatchObject({ metadata: expected });
  });

  it('hands the run context trace-content flag to the Claude child', async () => {
    // ARRANGE
    const expected = '1';

    // ACT
    const environment = await childEnvironment('claude', true);

    // ASSERT
    expect(environment.OTEL_LOG_USER_PROMPTS).toBe(expected);
    expect(environment.OTEL_LOG_TOOL_CONTENT).toBe(expected);
  });

  it('hands the run context trace-content flag to the Copilot child', async () => {
    // ARRANGE
    const expected = 'SPAN_ONLY';

    // ACT
    const environment = await childEnvironment('copilot', true);

    // ASSERT
    expect(environment.OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT).toBe(expected);
  });

  it('keeps a boolean trace-content flag when it parses the provider call', () => {
    // ARRANGE
    const text = JSON.stringify(callFor('claude', true));

    // ACT
    const parsed = parseProviderCall(text);

    // ASSERT
    expect(parsed.run.traceContent).toBe(true);
  });
});

describe('failure cases', () => {
  it('refuses a checkout the harness does not know', async () => {
    // ARRANGE
    const call = { ...callFor('copilot', false), context: { vars: { checkout: 'worktree' } } };

    // ACT
    const attempt = answerProviderCall(withAgentHarness(memoryPorts({}), { live: true, copilotBinary: 'copilot' }), {
      call,
      leaseEnvironment: {},
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(/checkout "worktree".*linked-worktree/);
  });

  it('refuses a run context whose trace-content flag is not a boolean', () => {
    // ARRANGE
    const call = { ...callFor('claude', true), run: { ...callFor('claude', true).run, traceContent: 'yes' } };

    // ACT
    const parse = () => parseProviderCall(JSON.stringify(call));

    // ASSERT
    expect(parse).toThrow('the provider call needs run');
  });
});

describe('edge cases', () => {
  it.each([[false], [undefined]])('keeps content off when the run context says %s', async (flag) => {
    // ARRANGE
    const expectedClaude = '0';
    const expectedCopilot = 'NO_CONTENT';

    // ACT
    const claude = await childEnvironment('claude', flag);
    const copilot = await childEnvironment('copilot', flag);

    // ASSERT
    expect(claude.OTEL_LOG_ASSISTANT_RESPONSES).toBe(expectedClaude);
    expect(copilot.OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT).toBe(expectedCopilot);
  });
});
