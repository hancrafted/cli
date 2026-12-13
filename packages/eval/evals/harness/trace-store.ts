export interface Span {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly startTime: number;
  readonly endTime?: number;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly statusCode?: number;
}

export interface TraceStore {
  store(runId: string, spans: readonly Span[]): Promise<void>;
  read(runId: string): Promise<readonly Span[]>;
}
