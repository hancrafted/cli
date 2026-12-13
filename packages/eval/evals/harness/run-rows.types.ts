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

export interface AssertionRef {
  readonly type?: string;
  readonly value?: unknown;
  readonly metric?: string;
  readonly weight?: number;
}

export interface GraderResult {
  readonly assertion?: AssertionRef;
  readonly pass: boolean;
  readonly notGraded: boolean;
}

export interface RunRow {
  readonly provider: string;
  readonly caseId?: string;
  readonly description?: string;
  readonly prompt: string;
  readonly vars: Readonly<Record<string, unknown>>;
  readonly success: boolean;
  readonly output: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly error?: string;
  readonly traceId?: string;
  readonly graders: readonly GraderResult[];
}
