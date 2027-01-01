import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { contentLeaks, logRecordsFromPost, nestingUnder, spansFromPost } from './claude-span-nesting.pure.ts';
import type { LogRecord, Span } from './claude-span-nesting.types.ts';
import { claudeSpec } from './claude.pure.ts';
import { traceVariables } from './host-agent-harness.impure.ts';
import { launchCli } from './launcher.impure.ts';
import { hostPorts } from './variable-ports.impure.ts';

const TRACE_ID = '0af7651916cd43dd8448eb211c80319c';
const RUN_SPAN_ID = 'b7ad6b7169203331';
const RUN_ID = 'claude-spans-nest-under-run';
const PROMPT = 'Run the shell command: ls. Then reply with ok.';
const RUN_TIMEOUT_MILLISECONDS = 4 * 60_000;
const OPERATOR_TELEMETRY = {
  CLAUDE_CODE_ENABLE_TELEMETRY: '1',
  OTEL_METRICS_EXPORTER: 'otlp',
  OTEL_LOG_USER_PROMPTS: '1',
  OTEL_LOG_TOOL_DETAILS: '1',
  OTEL_LOG_TOOL_CONTENT: '1',
};

const spans: Span[] = [];
const logRecords: LogRecord[] = [];
let server: Server;
let port = 0;
let folder = '';

beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      spans.push(...spansFromPost(request.url, body));
      logRecords.push(...logRecordsFromPost(request.url, body));
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
  folder = mkdtempSync(path.join(tmpdir(), 'claude-spans-nest-'));
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(folder, { recursive: true, force: true });
});

describe('success cases', () => {
  it("puts the Claude CLI interaction span under the run span from TRACEPARENT, with no content the operator's shell switches on", async () => {
    // ARRANGE
    const ports = hostPorts({
      PATH: process.env.PATH,
      HOME: homedir(),
      TMPDIR: tmpdir(),
      USER: process.env.USER,
      LOGNAME: process.env.LOGNAME,
      SHELL: process.env.SHELL,
      ...OPERATOR_TELEMETRY,
    });
    const git = await ports.proc.run({
      command: 'git',
      args: ['init', '-q'],
      cwd: folder as AbsolutePath,
      environment: ports.machine.baseEnvironment(),
      output: 'capture',
    });
    expect(git.code).toBe(0);
    const environment = traceVariables(claudeSpec, {
      traceparent: `00-${TRACE_ID}-${RUN_SPAN_ID}-01`,
      runId: RUN_ID,
      receiverPort: port,
    });
    const args = claudeSpec.args({
      skill: 'trace-probe',
      message: PROMPT,
      sessionId: crypto.randomUUID(),
      root: folder,
      model: 'haiku',
      effort: undefined,
      contextWindow: undefined,
      scripts: [],
    });

    // ACT
    const run = await launchCli(ports, {
      command: claudeSpec.binaryName,
      args,
      cwd: folder as AbsolutePath,
      environment,
      timeoutMilliseconds: RUN_TIMEOUT_MILLISECONDS,
    });
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const nesting = nestingUnder(spans, TRACE_ID);
    const leaks = contentLeaks(spans, logRecords);

    // ASSERT
    expect(run.exitCode, run.stderr).toBe(0);
    expect(nesting).toEqual({
      interactions: [{ traceId: TRACE_ID, parentSpanId: RUN_SPAN_ID, parentSource: 'env' }],
      outsideRunTrace: [],
    });
    expect(leaks).toEqual([]);
  });
});
