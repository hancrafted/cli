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

  it.each([
    ['ends with another code', [{ type: 'result', exitCode: 1 }]],
    ['ends with code 0 and printed an answer', [message('{"fields":{}}'), DONE]],
    ['has no result', []],
  ])('names the error of a session that %s as the failure', (_how, rest) => {
    // ARRANGE
    const stdout = stream({ type: 'session.error', data: { message: 'quota exceeded' } }, ...rest);

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.failure).toBe('quota exceeded');
  });

  it('names the code of a session that failed without an error', () => {
    // ARRANGE
    const stdout = stream({ type: 'result', exitCode: 3 });

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.failure).toBe('the session ended with code 3');
  });

  it('keeps the messages of a session that ended with code 0 as the output, also after an error', () => {
    // ARRANGE
    const stdout = stream(message('Done.'), { type: 'session.error', data: { message: 'quota exceeded' } }, DONE);

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Done.');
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

  it('does not take the error of a subagent for a failure of the run', () => {
    // ARRANGE
    const failure = { type: 'session.error', agentId: 'agent-1', data: { message: 'quota exceeded' } };
    const stdout = stream(failure, message('Done.'), DONE);

    // ACT
    const parsed = parseCopilotStream(stdout);

    // ASSERT
    expect(parsed).not.toHaveProperty('failure');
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
