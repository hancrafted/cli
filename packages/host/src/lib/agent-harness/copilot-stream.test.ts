import { describe, expect, it } from 'vitest';

import { parseCopilotStream } from './copilot-stream.pure.ts';

const stream = (...events: unknown[]): string => events.map((event) => JSON.stringify(event)).join('\n');
const message = (content: string, extra: object = {}) => ({ type: 'assistant.message', data: { content }, ...extra });
const DONE = { type: 'result', exitCode: 0 };

describe('success cases', () => {
  it('takes every message of the main thread in order and the tool calls with their arguments', () => {
    // ARRANGE
    const stdout = stream(
      message('Running cleanup.'),
      { type: 'tool.execution_start', data: { toolName: 'skill', arguments: { skill: 'cleanup' } } },
      message(''),
      message('Nothing to clean up.\n'),
      DONE,
    );

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed).toEqual({
      output: 'Running cleanup.\n\nNothing to clean up.',
      toolCalls: [{ name: 'skill', input: { skill: 'cleanup' } }],
    });
  });
});

describe('failure cases', () => {
  it('reports a failed session as error output', () => {
    // ARRANGE
    const failure = { type: 'session.error', data: { message: 'Model "x" is not available.' } };
    const stdout = stream(failure, { type: 'result', exitCode: 1 });

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('error: Model "x" is not available.');
  });

  it('returns empty output for a stream with no result, such as a run stopped at its timeout', () => {
    // ARRANGE
    const stdout = stream(message('partial'));

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('');
  });
});

describe('edge cases', () => {
  it('leaves the text of a subagent out of the output', () => {
    // ARRANGE
    const stdout = stream(message('GAMMA', { agentId: 'agent-1' }), message('Done.'), DONE);

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Done.');
  });

  it('skips a line that is not JSON', () => {
    // ARRANGE
    const stdout = `a warning\n${stream(message('Done.'), DONE)}`;

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Done.');
  });
});
