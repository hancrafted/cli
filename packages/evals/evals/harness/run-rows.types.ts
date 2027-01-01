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

export type Outcome = 'pass' | 'fail' | 'not-graded';

export interface Judgement {
  readonly prompt: string;
  readonly pass: boolean;
  readonly score?: number;
  readonly reason?: string;
}

export interface GraderResult {
  readonly name: string;
  readonly outcome: Outcome;
  readonly informational: boolean;
  readonly judgement?: Judgement;
}

export interface RunRow {
  readonly provider: string;
  readonly caseId?: string;
  readonly description?: string;
  readonly prompt?: string;
  readonly vars?: Readonly<Record<string, unknown>>;
  readonly success: boolean;
  readonly output: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly error?: string;
  readonly traceId?: string;
  readonly graders: readonly GraderResult[];
}

export interface RunRecord {
  readonly rows: RunRow[];
  readonly spans: Span[];
}
