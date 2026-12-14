export interface Span {
  readonly name: string;
  readonly traceId: string;
  readonly parentSpanId?: string;
}

interface Posted {
  readonly resourceSpans?: readonly { readonly scopeSpans?: readonly { readonly spans?: readonly Span[] }[] }[];
}

export const INTERACTION_SPAN = 'claude_code.interaction';

export function spansFromPost(url: string | undefined, body: string): Span[] {
  if (url !== '/v1/traces' || !body.startsWith('{')) return [];
  const posted = JSON.parse(body) as Posted;
  return (posted.resourceSpans ?? []).flatMap((resource) =>
    (resource.scopeSpans ?? []).flatMap((scope) => [...(scope.spans ?? [])]),
  );
}

export interface Nesting {
  readonly interactions: readonly { readonly traceId: string; readonly parentSpanId: string | undefined }[];
  readonly outsideRunTrace: readonly Span[];
}

export function nestingUnder(spans: readonly Span[], traceId: string): Nesting {
  return {
    interactions: spans
      .filter((span) => span.name === INTERACTION_SPAN)
      .map((span) => ({ traceId: span.traceId, parentSpanId: span.parentSpanId })),
    outsideRunTrace: spans.filter((span) => span.traceId !== traceId),
  };
}
