export interface TraceTarget {
  readonly phoenixUrl: string;
  readonly runId: string;
}

export type TraceEnvironment = Record<string, string>;

function resourceAttributes(project: string, cli: string, runId: string): string {
  return [
    ['openinference.project.name', project],
    ['eval.cli', cli],
    ['eval.run_id', runId],
  ]
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join(',');
}

function otlpExport(phoenixUrl: string): TraceEnvironment {
  return { OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf', OTEL_EXPORTER_OTLP_ENDPOINT: phoenixUrl };
}

export const claudeTraceEnvironment = ({ phoenixUrl, runId }: TraceTarget): TraceEnvironment => ({
  CLAUDE_CODE_ENABLE_TELEMETRY: '1',
  CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: '1',
  OTEL_TRACES_EXPORTER: 'otlp',
  OTEL_METRICS_EXPORTER: 'none',
  OTEL_LOGS_EXPORTER: 'none',
  OTEL_LOG_USER_PROMPTS: '1',
  OTEL_LOG_TOOL_DETAILS: '1',
  ...otlpExport(phoenixUrl),
  OTEL_RESOURCE_ATTRIBUTES: resourceAttributes('claude-code', 'claude', runId),
});

export const copilotTraceEnvironment = ({ phoenixUrl, runId }: TraceTarget): TraceEnvironment => ({
  COPILOT_OTEL_ENABLED: '1',
  COPILOT_OTEL_EXPORTER_TYPE: 'otlp-http',
  OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT: 'SPAN_ONLY',
  ...otlpExport(phoenixUrl),
  OTEL_RESOURCE_ATTRIBUTES: resourceAttributes('copilot', 'copilot', runId),
});
