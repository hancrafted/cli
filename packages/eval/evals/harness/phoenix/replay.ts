import { ProtobufTraceSerializer } from '@opentelemetry/otlp-transformer';
import { resourceFromAttributes } from '@opentelemetry/resources';
import type { Span } from '../trace-store.ts';
import { assertLoopback, PHOENIX_URL } from './loopback.pure.ts';

type ReadableSpan = Parameters<typeof ProtobufTraceSerializer.serializeRequest>[0][number];
type AttributeValue = string | number | boolean;

const INTERNAL_SPAN_KIND = 0;

/** `[seconds, nanoseconds]` from fractional milliseconds. */
const hrTime = (milliseconds: number): [number, number] => [
  Math.floor(milliseconds / 1000),
  Math.round((milliseconds % 1000) * 1e6),
];

/** OTLP attributes are primitives; anything else (promptfoo's nested vars, say) travels as JSON text. */
const primitive = (value: unknown): AttributeValue =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : JSON.stringify(value);

function toReadable(span: Span, project: string): ReadableSpan {
  const attributes = Object.fromEntries(Object.entries(span.attributes).map(([key, value]) => [key, primitive(value)]));
  const end = span.endTime ?? span.startTime;
  const context = (spanId: string) => ({ traceId: span.traceId, spanId, traceFlags: 1 });
  const readable = {
    name: span.name,
    kind: INTERNAL_SPAN_KIND,
    spanContext: () => context(span.spanId),
    parentSpanContext: span.parentSpanId === undefined ? undefined : context(span.parentSpanId),
    startTime: hrTime(span.startTime),
    endTime: hrTime(end),
    duration: hrTime(end - span.startTime),
    status: { code: span.statusCode ?? 0 },
    attributes,
    links: [],
    events: [],
    ended: true,
    // Phoenix files a trace under the project its resource names.
    resource: resourceFromAttributes({
      'service.name': String(attributes['service.name'] ?? 'unknown'),
      'openinference.project.name': project,
    }),
    instrumentationScope: { name: 'evals-replay' },
    droppedAttributesCount: 0,
    droppedEventsCount: 0,
    droppedLinksCount: 0,
  };
  return readable as unknown as ReadableSpan;
}

export interface Replay {
  readonly spans: readonly Span[];
  /** The Phoenix project the traces appear under, the skill's name. */
  readonly project: string;
  readonly url?: string;
}

/** Sends a stored run's spans to Phoenix's OTLP endpoint as protobuf, the only format it takes; resolves to the spans sent. */
export async function replayToPhoenix({ spans, project, url = PHOENIX_URL }: Replay): Promise<number> {
  const base = assertLoopback(url);
  if (spans.length === 0) return 0;
  const body = ProtobufTraceSerializer.serializeRequest(spans.map((span) => toReadable(span, project)));
  const response = await fetch(`${base}/v1/traces`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-protobuf' },
    body: body as BodyInit,
  }).catch((error: unknown) => {
    throw new Error(
      `Phoenix did not answer at ${base}; start it with evals/harness/phoenix/phoenix.sh start (${String(error)})`,
      { cause: error },
    );
  });
  if (!response.ok) throw new Error(`Phoenix refused the spans: HTTP ${response.status} from ${base}/v1/traces`);
  return spans.length;
}
