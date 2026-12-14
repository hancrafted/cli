export const receiverEndpoint = (port: number): string => `http://127.0.0.1:${port}`;

export function exportEnvironment(runId: string | undefined, receiverPort: number): Record<string, string> {
  return {
    OTEL_EXPORTER_OTLP_PROTOCOL: 'http/protobuf',
    OTEL_EXPORTER_OTLP_ENDPOINT: receiverEndpoint(receiverPort),
    ...(runId === undefined || runId === '' ? {} : { OTEL_RESOURCE_ATTRIBUTES: `eval.run_id=${runId}` }),
  };
}
