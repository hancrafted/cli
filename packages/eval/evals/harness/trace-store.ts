import type { Span } from './run-rows.types.ts';

export interface TraceStore {
  store(runId: string, spans: readonly Span[]): Promise<void>;
  read(runId: string): Promise<readonly Span[]>;
}
