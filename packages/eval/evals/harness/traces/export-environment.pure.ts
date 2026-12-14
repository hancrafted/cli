export const RECEIVER_ENDPOINT = 'http://127.0.0.1:4318';

export function exportEnvironment(runId: string | undefined): Record<string, string> {
  return {
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
    OTEL_EXPORTER_OTLP_ENDPOINT: RECEIVER_ENDPOINT,
    ...(runId === undefined || runId === '' ? {} : { OTEL_RESOURCE_ATTRIBUTES: `eval.run_id=${runId}` }),
  };
}
