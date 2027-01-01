import { describe, expect, it } from 'vitest';

import {
  contentLeaks,
  INTERACTION_SPAN,
  logRecordsFromPost,
  nestingUnder,
  spansFromPost,
} from './claude-span-nesting.pure.ts';

const TRACE = 'aa';
const RUN = 'bb';
const post = (spans: object[]): string => JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans }] }] });
const logPost = (logRecords: object[]): string => JSON.stringify({ resourceLogs: [{ scopeLogs: [{ logRecords }] }] });
const text = (key: string, stringValue: string) => ({ key, value: { stringValue } });

describe('success cases', () => {
  it('reads the spans of a JSON traces post', () => {
    // ARRANGE
    const body = post([{ name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN }]);

    // ACT
    const spans = spansFromPost('/v1/traces', body);

    // ASSERT
    expect(spans).toEqual([{ name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN }]);
  });

  it('reports the interaction span under the run span, parented from the environment, with nothing outside the run trace', () => {
    // ARRANGE
    const spans = [
      { name: INTERACTION_SPAN, traceId: TRACE, parentSpanId: RUN, attributes: [text('parent.source', 'env')] },
      { name: 'claude_code.llm_request', traceId: TRACE, parentSpanId: 'cc' },
    ];

    // ACT
    const nesting = nestingUnder(spans, TRACE);

    // ASSERT
    expect(nesting).toEqual({
      interactions: [{ traceId: TRACE, parentSpanId: RUN, parentSource: 'env' }],
      outsideRunTrace: [],
    });
  });

  it('finds no content leak in spans that carry only the prompt and token counts', () => {
    // ARRANGE
    const spans = [
      { name: INTERACTION_SPAN, traceId: TRACE, attributes: [text('new_context', 'reply with ok')] },
      { name: 'claude_code.llm_request', traceId: TRACE, attributes: [text('system_prompt_hash', 'h')] },
    ];

    // ACT
    const leaks = contentLeaks(
      spans,
      logRecordsFromPost('/v1/logs', logPost([{ body: { stringValue: 'api_request' } }])),
    );

    // ASSERT
    expect(leaks).toEqual([]);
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

  it('names every system prompt, model output and tool content the shell switches would add', () => {
    // ARRANGE
    const spans = [
      { name: 'claude_code.llm_request', traceId: TRACE, attributes: [text('response.model_output', 'ok')] },
      { name: 'claude_code.llm_request', traceId: TRACE, attributes: [text('system_prompt_preview', 'You are')] },
      { name: 'claude_code.llm_request', traceId: TRACE, events: [{ name: 'system_prompt' }] },
      { name: 'claude_code.tool', traceId: TRACE, attributes: [text('tool_input', '[TOOL INPUT: Bash]')] },
      { name: 'claude_code.tool', traceId: TRACE, attributes: [text('new_context', '[TOOL RESULT: Bash]\na.txt')] },
    ];
    const logs = logRecordsFromPost(
      '/v1/logs',
      logPost([{ attributes: [text('event.name', 'claude_code.system_prompt')] }]),
    );
    const expected = [
      'claude_code.llm_request response.model_output',
      'claude_code.llm_request system_prompt_preview',
      'claude_code.llm_request event system_prompt',
      'claude_code.tool tool_input',
      'claude_code.tool new_context tool result',
      'log claude_code.system_prompt',
    ];

    // ACT
    const leaks = contentLeaks(spans, logs);

    // ASSERT
    expect(leaks).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('ignores a protobuf body and a post to another path', () => {
    // ARRANGE
    const body = post([{ name: INTERACTION_SPAN, traceId: TRACE }]);

    // ACT
    const read = [
      ...spansFromPost('/v1/traces', '\u0001binary'),
      ...spansFromPost('/v1/logs', body),
      ...logRecordsFromPost('/v1/traces', logPost([{}])),
    ];

    // ASSERT
    expect(read).toEqual([]);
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
