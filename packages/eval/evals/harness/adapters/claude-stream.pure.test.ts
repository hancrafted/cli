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
      skillCalls: [],
    });
  });

  it('names each skill a Skill call loaded', () => {
    // ARRANGE
    const stdout = line({
      type: 'assistant',
      message: { content: [{ type: 'tool_use', id: 't1', name: 'Skill', input: { skill: 'principle-shift-left' } }] },
    });
    const loaded = [{ name: 'principle-shift-left' }];

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.skillCalls).toEqual(loaded);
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

  it('returns empty output for a stream with no result, such as a run stopped at its timeout', () => {
    // ARRANGE
    const stdout = line({ type: 'assistant', message: { content: [{ type: 'text', text: 'partial' }] } });

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed).toEqual({ output: '', toolCalls: [], skillCalls: [] });
  });

  it('marks a Skill call whose tool result reports an error', () => {
    // ARRANGE
    const stdout = [
      line({
        type: 'assistant',
        message: { content: [{ type: 'tool_use', id: 't1', name: 'Skill', input: { skill: 'absent' } }] },
      }),
      line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true }] } }),
    ].join('\n');
    const failed = [{ name: 'absent', is_error: true }];

    // ACT
    const parsed = parseClaudeStream(stdout);

    // ASSERT
    expect(parsed.skillCalls).toEqual(failed);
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
});
