export const receiverEndpoint = (port: number): string => `http://127.0.0.1:${port}`;

export function exportEnvironment(runId: string | undefined, receiverPort: number): Record<string, string> {
  return {
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
    OTEL_EXPORTER_OTLP_ENDPOINT: receiverEndpoint(receiverPort),
    ...(runId === undefined || runId === '' ? {} : { OTEL_RESOURCE_ATTRIBUTES: `eval.run_id=${runId}` }),
  };
}

const TELEMETRY_SWITCHES: ReadonlySet<string> = new Set([
  'CLAUDE_CODE_ENABLE_TELEMETRY',
  'CLAUDE_CODE_ENHANCED_TELEMETRY_BETA',
  'ENABLE_ENHANCED_TELEMETRY_BETA',
  'ENABLE_BETA_TRACING_DETAILED',
  'BETA_TRACING_ENDPOINT',
  'TRACEPARENT',
  'TRACESTATE',
]);

const TELEMETRY_PREFIXES = ['OTEL_', 'COPILOT_OTEL_', 'CLAUDE_CODE_OTEL_'];

export const isTelemetryVariable = (name: string): boolean =>
  TELEMETRY_SWITCHES.has(name) || TELEMETRY_PREFIXES.some((prefix) => name.startsWith(prefix));
