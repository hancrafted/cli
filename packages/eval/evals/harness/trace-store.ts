export interface Span {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  /** Milliseconds since the epoch; may be fractional. */
  readonly startTime: number;
  readonly endTime?: number;
  readonly attributes: Readonly<Record<string, unknown>>;
  /** OpenTelemetry status: 0 unset, 1 ok, 2 error. */
  readonly statusCode?: number;
}

/** Where a run's spans are kept: the harness writes them as `traces.json` in the run's results, and the Phoenix export reads them back. */
export interface TraceStore {
  store(runId: string, spans: readonly Span[]): Promise<void>;
  read(runId: string): Promise<readonly Span[]>;
}
