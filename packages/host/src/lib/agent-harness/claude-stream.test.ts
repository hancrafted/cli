import { describe, expect, it } from 'vitest';
import { parseClaudeStream } from './claude-stream.pure.ts';

const line = (event: unknown): string => JSON.stringify(event);

describe('success cases', () => {
  it('takes the output from the result event and the tool calls from assistant events', () => {
    // ARRANGE
    const stdout = [
      line({
        type: 'assistant',
        message: { content: [{ type: 'tool_use', name: 'Agent', input: { model: 'haiku' } }] },
      }),
      line({ type: 'result', is_error: false, result: 'Which concern?' }),
    ].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed).toEqual({
      output: 'Which concern?',
      toolCalls: [{ name: 'Agent', input: { model: 'haiku' } }],
    });
  });

  it('keeps every message of the run in order, the last one once', () => {
    // ARRANGE
    const stdout = [
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Note: older home.' }] } }),
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Which concern?' }] } }),
      line({ type: 'result', is_error: false, result: 'Which concern?' }),
    ].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Note: older home.\n\nWhich concern?');
  });
});

describe('failure cases', () => {
  it('reports an error result as output so graders fail on it', () => {
    // ARRANGE
    const stdout = line({ type: 'result', is_error: true, result: 'Credit balance is too low' });

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.output).toContain('Credit balance is too low');
  });

  it.each([
    ['its result', { result: 'API Error: 429' }, 'API Error: 429'],
    ['the kind of the end when there is no result', { subtype: 'error_max_turns' }, 'error_max_turns'],
  ])('names as the failure of an error result %s', (_what, end, expected) => {
    // ARRANGE
    const stdout = line({ type: 'result', is_error: true, ...end });

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.failure).toBe(expected);
  });

  it('returns empty output for a stream with no result, such as a run stopped at its timeout', () => {
    // ARRANGE
    const stdout = line({ type: 'assistant', message: { content: [{ type: 'text', text: 'partial' }] } });

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed).toEqual({ output: '', toolCalls: [] });
  });
});

describe('edge cases', () => {
  it('skips lines that are not JSON', () => {
    // ARRANGE
    const stdout = ['Warning: noise', line({ type: 'result', is_error: false, result: 'done' })].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('done');
  });

  it('keeps tool calls from subagent turns in order', () => {
    // ARRANGE
    const stdout = [
      line({
        type: 'assistant',
        parent_tool_use_id: 't0',
        message: { content: [{ type: 'tool_use', name: 'Read', input: {} }] },
      }),
      line({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: {} }] } }),
    ].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.toolCalls.map(({ name }) => name)).toEqual(['Read', 'Bash']);
  });

  it('leaves the text of subagent turns out of the output', () => {
    // ARRANGE
    const stdout = [
      line({
        type: 'assistant',
        parent_tool_use_id: 't0',
        message: { content: [{ type: 'text', text: 'docs report' }] },
      }),
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Which concern?' }] } }),
      line({ type: 'result', is_error: false, result: 'Which concern?' }),
    ].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Which concern?');
  });

  it('adds the result when no message holds it', () => {
    // ARRANGE
    const stdout = [
      line({ type: 'assistant', message: { content: [{ type: 'text', text: 'Working.' }] } }),
      line({ type: 'result', is_error: false, result: 'Which concern?' }),
    ].join('\n');

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Working.\n\nWhich concern?');
  });
});
