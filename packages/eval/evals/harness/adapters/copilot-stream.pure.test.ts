import { describe, expect, it } from 'vitest';
import { parseCopilotStream } from './copilot-stream.pure.ts';

const line = (type: string, data: unknown): string => JSON.stringify({ type, data });
const reply = (content: string): string => line('assistant.message', { content });
const start = (toolCallId: string, toolName: string, args: unknown): string =>
  line('tool.execution_start', { toolCallId, toolName, arguments: args });
const complete = (toolCallId: string, success: boolean): string =>
  line('tool.execution_complete', { toolCallId, success, result: { content: 'private result' } });
const skillStart = start('c1', 'skill', { skill: 'principle-shift-left' });

describe('success cases', () => {
  it('takes the last reply with text, the tool names and the loaded skills, and no tool result', () => {
    // ARRANGE
    const stdout = [
      line('session.start', { sessionId: 'synthetic' }),
      reply(''),
      skillStart,
      complete('c1', true),
      start('c2', 'view', { path: '/tmp/x' }),
      complete('c2', true),
      reply('Check the API first.'),
      JSON.stringify({ type: 'result', exitCode: 0 }),
    ].join('\n');
    const expected = {
      output: 'Check the API first.',
      toolCalls: [{ name: 'skill' }, { name: 'view' }],
      skillCalls: [{ name: 'principle-shift-left' }],
    };

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('marks a skill call whose completion reports failure', () => {
    // ARRANGE
    const stdout = [skillStart, complete('c1', false)].join('\n');
    const failed = [{ name: 'principle-shift-left', is_error: true }];

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.skillCalls).toEqual(failed);
  });

  it('returns empty output for a stream with no reply, so the run counts as failed', () => {
    // ARRANGE
    const stdout = [skillStart, reply('  ')].join('\n');

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('');
  });
});

describe('edge cases', () => {
  it('skips lines that are not JSON events', () => {
    // ARRANGE
    const stdout = ['Warning: noise', '[1]', reply('done')].join('\n');

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('done');
  });
});
