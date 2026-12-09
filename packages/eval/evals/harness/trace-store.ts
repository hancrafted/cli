export interface Span {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly startTime: number;
  readonly endTime?: number;
  readonly attributes: Readonly<Record<string, unknown>>;
}

/** Where a run's spans are kept; the harness writes `traces.json` into the run's results, #185 implements the port; knip ignores this file's unused types until then. */
export interface TraceStore {
  store(runId: string, spans: readonly Span[]): Promise<void>;
  read(runId: string): Promise<readonly Span[]>;
}
