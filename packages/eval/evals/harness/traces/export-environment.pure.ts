/** Where promptfoo's OTLP receiver listens: its default port, bound to loopback; the skill configs leave `tracing.otlp.http` at those defaults. */
export const RECEIVER_ENDPOINT = 'http://127.0.0.1:4318';

/** The OTLP variables every CLI reads to export its spans to promptfoo's receiver, tagged with the run. */
export function exportEnvironment(runId: string | undefined): Record<string, string> {
  return {
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
    OTEL_EXPORTER_OTLP_ENDPOINT: RECEIVER_ENDPOINT,
    ...(runId === undefined || runId === '' ? {} : { OTEL_RESOURCE_ATTRIBUTES: `eval.run_id=${runId}` }),
  };
}
