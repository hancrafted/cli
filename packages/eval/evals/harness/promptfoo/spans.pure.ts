import { isRecord } from '../guards.pure.ts';
import type { Span } from '../run-rows.types.ts';

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const numeric = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);
const present = (entries: Record<string, string | number | undefined>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(entries).filter(([, value]) => value !== undefined)) as Record<
    string,
    string | number
  >;

function toSpan(traceId: string, value: unknown): Span {
  const record = isRecord(value) ? value : {};
  const spanId = text(record.spanId);
  const name = text(record.name);
  if (spanId === undefined || name === undefined) {
    throw new Error(`trace ${traceId} holds a span without a spanId or a name`);
  }
  return {
    traceId,
    spanId,
    name,
    startTime: numeric(record.startTime) ?? 0,
    attributes: isRecord(record.attributes) ? record.attributes : {},
    ...present({
      parentSpanId: text(record.parentSpanId),
      endTime: numeric(record.endTime),
      statusCode: numeric(record.statusCode),
    }),
  };
}

export function spansFromOutput(output: unknown): Span[] {
  if (!isRecord(output) || Array.isArray(output)) throw new Error('not a promptfoo output: expected a JSON object');
  const traces = Array.isArray(output.traces) ? output.traces : [];
  return traces.flatMap((trace: unknown) => {
    if (!isRecord(trace) || typeof trace.traceId !== 'string' || !Array.isArray(trace.spans)) {
      throw new Error('promptfoo output holds a trace without a traceId or spans');
    }
    const { traceId } = trace;
    return trace.spans.map((span: unknown) => toSpan(traceId, span));
  });
}

const EXPLANATION = 'gen_ai.evaluation.explanation';

export function withoutGraderExplanations(spans: readonly Span[]): Span[] {
  return spans.map((span) => {
    if (!(EXPLANATION in span.attributes)) return span;
    const { [EXPLANATION]: _reason, ...attributes } = span.attributes;
    return { ...span, attributes };
  });
}
