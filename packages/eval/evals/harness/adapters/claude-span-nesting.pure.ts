interface AttributeValue {
  readonly stringValue?: string;
}

interface Attribute {
  readonly key: string;
  readonly value?: AttributeValue;
}

export interface Span {
  readonly name: string;
  readonly traceId: string;
  readonly parentSpanId?: string;
  readonly attributes?: readonly Attribute[];
  readonly events?: readonly { readonly name: string }[];
}

export interface LogRecord {
  readonly body?: AttributeValue;
  readonly attributes?: readonly Attribute[];
}

interface PostedSpans {
  readonly resourceSpans?: readonly { readonly scopeSpans?: readonly { readonly spans?: readonly Span[] }[] }[];
}

interface PostedLogs {
  readonly resourceLogs?: readonly {
    readonly scopeLogs?: readonly { readonly logRecords?: readonly LogRecord[] }[];
  }[];
}

export const INTERACTION_SPAN = 'claude_code.interaction';

const CONTENT_ATTRIBUTES = ['tool_input', 'response.model_output', 'system_prompt_preview'];
const TOOL_RESULT_CONTEXT = '[TOOL RESULT:';
const SYSTEM_PROMPT_EVENT = 'system_prompt';

const isJsonPost = (url: string | undefined, path: string, body: string): boolean =>
  url === path && body.startsWith('{');

export function spansFromPost(url: string | undefined, body: string): Span[] {
  if (!isJsonPost(url, '/v1/traces', body)) return [];
  const posted = JSON.parse(body) as PostedSpans;
  return (posted.resourceSpans ?? []).flatMap((resource) =>
    (resource.scopeSpans ?? []).flatMap((scope) => [...(scope.spans ?? [])]),
  );
}

export function logRecordsFromPost(url: string | undefined, body: string): LogRecord[] {
  if (!isJsonPost(url, '/v1/logs', body)) return [];
  const posted = JSON.parse(body) as PostedLogs;
  return (posted.resourceLogs ?? []).flatMap((resource) =>
    (resource.scopeLogs ?? []).flatMap((scope) => [...(scope.logRecords ?? [])]),
  );
}

const stringAttribute = (attributes: readonly Attribute[] | undefined, key: string): string | undefined =>
  attributes?.find((attribute) => attribute.key === key)?.value?.stringValue;

export interface Nesting {
  readonly interactions: readonly {
    readonly traceId: string;
    readonly parentSpanId: string | undefined;
    readonly parentSource: string | undefined;
  }[];
  readonly outsideRunTrace: readonly Span[];
}

export function nestingUnder(spans: readonly Span[], traceId: string): Nesting {
  return {
    interactions: spans
      .filter((span) => span.name === INTERACTION_SPAN)
      .map((span) => ({
        traceId: span.traceId,
        parentSpanId: span.parentSpanId,
        parentSource: stringAttribute(span.attributes, 'parent.source'),
      })),
    outsideRunTrace: spans.filter((span) => span.traceId !== traceId),
  };
}

function spanLeaks(span: Span): string[] {
  const attributes = CONTENT_ATTRIBUTES.filter((key) =>
    (span.attributes ?? []).some((attribute) => attribute.key === key),
  ).map((key) => `${span.name} ${key}`);
  const toolResult = stringAttribute(span.attributes, 'new_context')?.startsWith(TOOL_RESULT_CONTEXT)
    ? [`${span.name} new_context tool result`]
    : [];
  const events = (span.events ?? [])
    .filter((event) => event.name === SYSTEM_PROMPT_EVENT)
    .map((event) => `${span.name} event ${event.name}`);
  return [...attributes, ...toolResult, ...events];
}

const logName = (record: LogRecord): string =>
  stringAttribute(record.attributes, 'event.name') ?? record.body?.stringValue ?? '';

export function contentLeaks(spans: readonly Span[], logRecords: readonly LogRecord[]): string[] {
  const logs = logRecords
    .map(logName)
    .filter((name) => name.endsWith(SYSTEM_PROMPT_EVENT))
    .map((name) => `log ${name}`);
  return [...spans.flatMap(spanLeaks), ...logs];
}
