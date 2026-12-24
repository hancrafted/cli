import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessEnvironment } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createCliAgent, type CliSpec } from '../cli-agent.ts';
import { claudeSpec } from './claude.ts';
import { copilotSpec } from './copilot.ts';

const RECEIVER_PORT = 49_321;
const RECEIVER = 'http://127.0.0.1:49321';
const TRACEPARENT = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';
const RUN_ID = 'a1b2c3d4';

const OPERATOR_SHELL = {
  PATH: '/usr/bin:/bin',
  HOME: '/home/operator',
  CLAUDE_CODE_ENABLE_TELEMETRY: '1',
  CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
  OTEL_METRICS_EXPORTER: 'otlp',
  OTEL_LOGS_EXPORTER: 'otlp',
  OTEL_TRACES_EXPORTER: 'otlp',
  OTEL_LOG_USER_PROMPTS: '1',
  OTEL_LOG_ASSISTANT_RESPONSES: '1',
  OTEL_LOG_TOOL_DETAILS: '1',
  OTEL_LOG_TOOL_CONTENT: '1',
  OTEL_LOG_RAW_API_BODIES: 'file:/tmp/bodies',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'https://collector.example.com',
  OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: 'https://collector.example.com/v1/traces',
  OTEL_EXPORTER_OTLP_HEADERS: 'authorization=Bearer shell-token',
  OTEL_EXPORTER_OTLP_PROTOCOL: 'grpc',
  OTEL_RESOURCE_ATTRIBUTES: 'team=operator',
  COPILOT_OTEL_ENABLED: 'false',
  COPILOT_OTEL_FILE_EXPORTER_PATH: '/tmp/copilot-spans.jsonl',
  ENABLE_BETA_TRACING_DETAILED: '0',
  BETA_TRACING_ENDPOINT: 'https://collector.example.com',
  TRACEPARENT: '00-11111111111111111111111111111111-2222222222222222-01',
};

const CLAUDE_TRACING = {
  ENABLE_BETA_TRACING_DETAILED: '1',
  BETA_TRACING_ENDPOINT: RECEIVER,
  OTEL_METRICS_EXPORTER: 'none',
  OTEL_LOGS_EXPORTER: 'none',
  OTEL_LOG_USER_PROMPTS: '0',
  OTEL_LOG_ASSISTANT_RESPONSES: '0',
  OTEL_LOG_TOOL_DETAILS: '0',
  OTEL_LOG_TOOL_CONTENT: '0',
};

const CLAUDE_CONTENT_ON = {
  OTEL_LOG_USER_PROMPTS: '1',
  OTEL_LOG_ASSISTANT_RESPONSES: '1',
  OTEL_LOG_TOOL_DETAILS: '1',
  OTEL_LOG_TOOL_CONTENT: '1',
};

const COPILOT_TRACING = {
  COPILOT_OTEL_ENABLED: '1',
  COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
  OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: 'NO_CONTENT',
};

const COPILOT_CONTENT_ON = { OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: 'SPAN_ONLY' };

const RUN_EXPORT = {
  TRACEPARENT,
  OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
  OTEL_EXPORTER_OTLP_ENDPOINT: RECEIVER,
  OTEL_RESOURCE_ATTRIBUTES: `eval.run_id=${RUN_ID}`,
};

const SILENT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

const SHELL_WITHOUT_TELEMETRY = { PATH: OPERATOR_SHELL.PATH, HOME: OPERATOR_SHELL.HOME };

async function spawnEnvironment(
  spec: CliSpec,
  traceparent: string | undefined,
  traceContent?: boolean,
): Promise<ProcessEnvironment> {
  const ports = memoryPorts({
    variables: OPERATOR_SHELL,
    respond: (request, files) => {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/refine/SKILL.md`, '---\n');
      return SILENT;
    },
  });
  const agent = createCliAgent(spec, ports, {
    repo: '/repo' as AbsolutePath,
    binary: spec.binaryName,
    runId: RUN_ID,
    receiverPort: RECEIVER_PORT,
    ...(traceContent === undefined ? {} : { traceContent }),
  });
  await agent.run({ message: 'hi', install: { kind: 'single', skill: 'refine' }, ref: 'HEAD', traceparent });
  const launched = ports.ran().filter((request) => request.command === spec.binaryName);
  expect(launched).toHaveLength(1);
  return launched[0]?.environment ?? ({} as ProcessEnvironment);
}

describe('success cases', () => {
  it('starts a traced Claude with the run receiver and content logging off, whatever the shell exports', async () => {
    // ARRANGE
    const expected = { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...CLAUDE_TRACING };

    // ACT
    const environment = await spawnEnvironment(claudeSpec, TRACEPARENT);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('starts a traced Copilot with its own tracing variables, no span content and the run receiver, whatever the shell exports', async () => {
    // ARRANGE
    const expected = { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...COPILOT_TRACING };

    // ACT
    const environment = await spawnEnvironment(copilotSpec, TRACEPARENT);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('turns on the four Claude content switches for a run that asks for trace content', async () => {
    // ARRANGE
    const expected = { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...CLAUDE_TRACING, ...CLAUDE_CONTENT_ON };

    // ACT
    const environment = await spawnEnvironment(claudeSpec, TRACEPARENT, true);

    // ASSERT
    expect(environment).toEqual(expected);
  });

  it('turns on Copilot span content for a run that asks for trace content', async () => {
    // ARRANGE
    const expected = { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...COPILOT_TRACING, ...COPILOT_CONTENT_ON };

    // ACT
    const environment = await spawnEnvironment(copilotSpec, TRACEPARENT, true);

    // ASSERT
    expect(environment).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('never hands an agent the headers or endpoints that would send its spans to the shell collector', async () => {
    // ARRANGE
    const redirecting = [
      'OTEL_EXPORTER_OTLP_HEADERS',
      'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
      'COPILOT_OTEL_FILE_EXPORTER_PATH',
    ];

    // ACT
    const environments = await Promise.all(
      [claudeSpec, copilotSpec].map((spec) => spawnEnvironment(spec, TRACEPARENT)),
    );

    // ASSERT
    for (const environment of environments) {
      for (const name of redirecting) expect(environment).not.toHaveProperty(name);
    }
  });
});

describe('edge cases', () => {
  it('starts an untraced agent with no telemetry variable at all, so the shell cannot turn its export on', async () => {
    // ARRANGE
    const expected = SHELL_WITHOUT_TELEMETRY;

    // ACT
    const environments = await Promise.all([claudeSpec, copilotSpec].map((spec) => spawnEnvironment(spec, undefined)));

    // ASSERT
    expect(environments).toEqual([expected, expected]);
  });

  it('keeps both agents content-free when the run says trace content is off', async () => {
    // ARRANGE
    const expected = [
      { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...CLAUDE_TRACING },
      { ...SHELL_WITHOUT_TELEMETRY, ...RUN_EXPORT, ...COPILOT_TRACING },
    ];

    // ACT
    const environments = await Promise.all(
      [claudeSpec, copilotSpec].map((spec) => spawnEnvironment(spec, TRACEPARENT, false)),
    );

    // ASSERT
    expect(environments).toEqual(expected);
  });

  it('adds no content variable to an untraced agent, flag or not', async () => {
    // ARRANGE
    const expected = [SHELL_WITHOUT_TELEMETRY, SHELL_WITHOUT_TELEMETRY];

    // ACT
    const environments = await Promise.all(
      [claudeSpec, copilotSpec].map((spec) => spawnEnvironment(spec, undefined, true)),
    );

    // ASSERT
    expect(environments).toEqual(expected);
  });
});
