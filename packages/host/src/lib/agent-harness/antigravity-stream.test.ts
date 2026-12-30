import { describe, expect, it } from 'vitest';
import { parseAntigravityStream } from './antigravity-stream.pure.ts';

const MAIN = 'main';

const lines = (...events: readonly unknown[]): string =>
  [{ event: 'init', conversation_id: MAIN, init: {} }, ...events].map((event) => JSON.stringify(event)).join('\n');

const step = (update: Readonly<Record<string, unknown>>) => ({
  event: 'step_update',
  step_update: { conversation_id: MAIN, state: 'DONE', step_type: 'agent_response', ...update },
});

const result = (fields: Readonly<Record<string, unknown>>) => ({ event: 'result', result: fields });

describe('success cases', () => {
  it('passes when the text pieces of each message are joined and the final message is there once', () => {
    // ARRANGE
    const stdout = lines(
      step({ step_index: 1, text_delta: 'Reading.' }),
      step({ step_index: 3, state: 'ACTIVE', text_delta: 'Which ' }),
      step({ step_index: 3, text_delta: 'workflow?\n' }),
      result({ status: 'SUCCESS', response: 'Which workflow?\n' }),
    );

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Reading.\n\nWhich workflow?');
    expect(parsed.failure).toBeUndefined();
  });

  it('passes when a tool step counts once, by its name and parameters', () => {
    // ARRANGE
    const parameters = { CommandLine: 'bash .agents/skills/refine/scripts/home.sh' };
    const tool = { step_index: 2, step_type: 'tool', tool_name: 'run_command', tool_info: { parameters } };
    const stdout = lines(step({ ...tool, state: 'ACTIVE' }), step(tool), result({ status: 'SUCCESS', response: 'ok' }));

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.toolCalls).toEqual([{ name: 'run_command', input: parameters }]);
  });
});

describe('failure cases', () => {
  it('fails when an error result hides its error', () => {
    // ARRANGE
    const stdout = lines(result({ status: 'ERROR', response: '', error: 'quota exhausted' }));

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('error: quota exhausted');
    expect(parsed.failure).toBe('quota exhausted');
  });

  it('fails when a run that a refused permission ended has output', () => {
    // ARRANGE
    const stdout = lines(step({ step_index: 1, text_delta: 'Reading.' }), result({ status: 'SUCCESS', response: '' }));

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('');
  });
});

describe('edge cases', () => {
  it('passes when a message that was cut off and written again counts once', () => {
    // ARRANGE
    const stdout = lines(
      step({ step_index: 5, state: 'ACTIVE', text_delta: 'Which work' }),
      step({ step_index: 6, step_type: 'error_message' }),
      step({ step_index: 7, text_delta: 'Which workflow?' }),
      result({ status: 'SUCCESS', response: 'Which workflow?' }),
    );

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Which workflow?');
  });

  it('passes when the steps of a subagent conversation are left out', () => {
    // ARRANGE
    const stdout = lines(
      step({ conversation_id: 'child', step_index: 1, text_delta: 'docs report' }),
      result({ status: 'SUCCESS', response: 'Which workflow?' }),
    );

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Which workflow?');
  });

  it('fails when a stream with no result has output, such as a run stopped at its timeout', () => {
    // ARRANGE
    const stdout = lines(step({ step_index: 1, text_delta: 'partial' }));

    // ACT
    const parsed = parseAntigravityStream(stdout);

    // ASSERT
    expect(parsed).toEqual({ output: '', toolCalls: [] });
  });
});
