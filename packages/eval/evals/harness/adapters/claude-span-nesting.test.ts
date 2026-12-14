import { describe, expect, it } from 'vitest';
import { INTERACTION_SPAN, nestingUnder, spansFromPost } from './claude-span-nesting.pure.ts';

const TRACE = 'aa';
const RUN = 'bb';
const post = (spans: object[]): string => JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans }] }] });

describe('success cases', () => {
  it('reads the spans of a JSON traces post', () => {
    // ARRANGE
    const body = post([{ name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN }]);

    // ACT
    const spans = spansFromPost('/v1/traces', body);

    // ASSERT
    expect(spans).toEqual([{ name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN }]);
  });

  it('reports the interaction span under the run span with nothing outside the run trace', () => {
    // ARRANGE
    const spans = [
      { name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN },
      { name: 'claude_code.llm_request', traceId: TRACE, parentSpanId: 'cc' },
    ];

    // ACT
    const nesting = nestingUnder(spans, TRACE);

    // ASSERT
    expect(nesting).toEqual({ interactions: [{ traceId: TRACE, parentSpanId: RUN }], outsideRunTrace: [] });
  });
});

describe('failure cases', () => {
  it('reports spans that started new traces and no interaction span, as the standard OTLP path does', () => {
    // ARRANGE
    const spans = [{ name: 'claude_code.tool', traceId: 'other', parentSpanId: 'dd' }];

    // ACT
    const nesting = nestingUnder(spans, TRACE);

    // ASSERT
    expect(nesting).toEqual({ interactions: [], outsideRunTrace: spans });
  });
});

describe('edge cases', () => {
  it('ignores a protobuf body and a post to another path', () => {
    // ARRANGE
    const body = post([{ name: INTERACTION_SPAN, traceId: TRACE }]);

    // ACT
    const spans = [...spansFromPost('/v1/traces', '\u0001binary'), ...spansFromPost('/v1/logs', body)];

    // ASSERT
    expect(spans).toEqual([]);
  });

  it('reads an empty post as no spans', () => {
    // ARRANGE
    const body = '{}';

    // ACT
    const spans = spansFromPost('/v1/traces', body);

    // ASSERT
    expect(spans).toEqual([]);
  });
});
