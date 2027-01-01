import { describe, expect, it } from 'vitest';

import type { GraderResult, Judgement, RunRow, Span } from '../run-rows.types.ts';
import { withRunContent } from './run-content.pure.ts';

const messages = [
  { role: 'system', content: 'You are grading output' },
  { role: 'user', content: '<Output>round</Output><Rubric>asks C2</Rubric>' },
];
const judgement: Judgement = { prompt: JSON.stringify(messages), pass: true, score: 1, reason: 'asks C2' };
const judge = (overrides: Partial<Judgement> = {}): GraderResult => ({
  name: 'asks-update',
  outcome: 'pass',
  informational: false,
  judgement: { ...judgement, ...overrides },
});
const codeGrader: GraderResult = { name: 'asks-workflow', outcome: 'pass', informational: false };

const rowOf = (overrides: Partial<RunRow> = {}): RunRow => ({
  provider: 'fake',
  prompt: '/refine T-7',
  success: true,
  output: 'round',
  metadata: {},
  traceId: 'trace-1',
  graders: [codeGrader, judge()],
  ...overrides,
});

const spanOf = (name: string, attributes: Span['attributes'], traceId = 'trace-1'): Span => ({
  traceId,
  spanId: name,
  name,
  startTime: 0,
  attributes,
});
const targetSpan = spanOf('fake', { 'promptfoo.span.role': 'target', 'promptfoo.provider.id': 'agent:fake' });
const judgeSpan = spanOf('grader provider agent:judge', {
  'promptfoo.span.role': 'grader',
  'promptfoo.provider.id': 'agent:judge',
});
const graderSpan = spanOf('grader llm-rubric', {
  'promptfoo.span.role': 'grader',
  'promptfoo.grader.id': 'llm-rubric',
});

describe('success cases', () => {
  it('puts the prompt and the answer of the judge on the span of the judge call', () => {
    // ARRANGE
    const expected = {
      ...judgeSpan.attributes,
      'openinference.span.kind': 'LLM',
      'input.value': judgement.prompt,
      'input.mime_type': 'application/json',
      'output.value': JSON.stringify({ pass: true, score: 1, reason: 'asks C2' }),
      'output.mime_type': 'application/json',
      'llm.input_messages.0.message.role': 'system',
      'llm.input_messages.0.message.content': messages[0]?.content,
      'llm.input_messages.1.message.role': 'user',
      'llm.input_messages.1.message.content': messages[1]?.content,
    };

    // ACT
    const [span] = withRunContent([judgeSpan], [rowOf()]);

    // ASSERT
    expect(span?.attributes).toEqual(expected);
  });

  it('puts the prompt and the reply of the skill run on the provider span', () => {
    // ARRANGE
    const expected = {
      ...targetSpan.attributes,
      'openinference.span.kind': 'AGENT',
      'input.value': '/refine T-7',
      'input.mime_type': 'text/plain',
      'output.value': 'round',
      'output.mime_type': 'text/plain',
    };

    // ACT
    const [span] = withRunContent([targetSpan], [rowOf()]);

    // ASSERT
    expect(span?.attributes).toEqual(expected);
  });

  it('gives each span the content of the row its trace belongs to', () => {
    // ARRANGE
    const second = { ...targetSpan, traceId: 'trace-2' };
    const rows = [rowOf({ traceId: 'trace-2', output: 'second' }), rowOf({ output: 'first' })];

    // ACT
    const spans = withRunContent([targetSpan, second], rows);

    // ASSERT
    expect(spans.map(({ attributes }) => attributes['output.value'])).toEqual(['first', 'second']);
  });
});

describe('failure cases', () => {
  it('shows the error of a run that gave no reply', () => {
    // ARRANGE
    const failed = rowOf({ output: '', error: 'run failed: exit 1' });

    // ACT
    const [span] = withRunContent([targetSpan], [failed]);

    // ASSERT
    expect(span?.attributes['output.value']).toBe('run failed: exit 1');
  });

  it('leaves the judge spans of a row with several judges alone, since nothing says which is which', () => {
    // ARRANGE
    const row = rowOf({ graders: [judge(), judge({ reason: 'another' })] });

    // ACT
    const spans = withRunContent([judgeSpan], [row]);

    // ASSERT
    expect(spans).toEqual([judgeSpan]);
  });
});

describe('edge cases', () => {
  it('leaves a span alone that belongs to no row, or is neither a provider nor a judge call', () => {
    // ARRANGE
    const spans = [{ ...targetSpan, traceId: 'unknown' }, graderSpan];

    // ACT
    const unchanged = withRunContent(spans, [rowOf()]);

    // ASSERT
    expect(unchanged).toEqual(spans);
  });

  it.each(['grade this', '{"role":"user"}', '[1]'])(
    'keeps a judge prompt that is no message list as text: %s',
    (prompt) => {
      // ARRANGE
      const row = rowOf({ graders: [judge({ prompt })] });

      // ACT
      const [span] = withRunContent([judgeSpan], [row]);

      // ASSERT
      expect(span?.attributes).toMatchObject({ 'input.value': prompt, 'input.mime_type': 'text/plain' });
      expect(Object.keys(span?.attributes ?? {}).filter((key) => key.startsWith('llm.'))).toEqual([]);
    },
  );
});
