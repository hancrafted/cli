import { describe, expect, it } from 'vitest';
import { spansFromOutput } from './spans.pure.ts';

const providerSpan = {
  spanId: '92db92594e27ff02',
  parentSpanId: 'e6818e037bcbfeed',
  name: 'fake',
  startTime: 1796859438737,
  endTime: 1796859438949.6,
  attributes: { 'promptfoo.span.role': 'target' },
  statusCode: 1,
};

describe('success cases', () => {
  it('flattens the traces of promptfoo.json into spans that each carry their trace id', () => {
    // ARRANGE
    const cliSpan = { spanId: 'cc00', parentSpanId: '92db92594e27ff02', name: 'fake_cli.interaction', startTime: 1 };
    const output = {
      evalId: 'eval-1',
      traces: [
        { traceId: 't1', evaluationId: 'eval-1', testCaseId: '0-0', spans: [providerSpan, cliSpan] },
        { traceId: 't2', evaluationId: 'eval-1', testCaseId: '0-1', spans: [{ ...providerSpan, spanId: 'dd00' }] },
      ],
    };

    // ACT
    const spans = spansFromOutput(output);

    // ASSERT
    expect(spans.map((span) => [span.traceId, span.spanId, span.parentSpanId])).toEqual([
      ['t1', '92db92594e27ff02', 'e6818e037bcbfeed'],
      ['t1', 'cc00', '92db92594e27ff02'],
      ['t2', 'dd00', 'e6818e037bcbfeed'],
    ]);
    expect(spans[0]).toEqual({ ...providerSpan, traceId: 't1' });
    expect(spans[1]?.attributes).toEqual({});
  });
});

describe('failure cases', () => {
  it.each([null, 'text', 3, []])('refuses %j, which is not a promptfoo output', (output) => {
    // ARRANGE
    const refusal = /promptfoo output/;

    // ACT
    const read = () => spansFromOutput(output);

    // ASSERT
    expect(read).toThrow(refusal);
  });

  it('refuses a trace whose span lacks an id or a name, naming the trace', () => {
    // ARRANGE
    const output = { traces: [{ traceId: 't9', spans: [{ name: 'x', startTime: 1 }] }] };

    // ACT
    const read = () => spansFromOutput(output);

    // ASSERT
    expect(read).toThrow(/trace t9/);
  });
});

describe('edge cases', () => {
  it('returns no spans for an output without traces, as a run with tracing off writes', () => {
    // ARRANGE
    const output = { evalId: 'eval-1', results: {} };

    // ACT
    const spans = spansFromOutput(output);

    // ASSERT
    expect(spans).toEqual([]);
  });
});
