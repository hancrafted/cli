import { describe, expect, it } from 'vitest';
import { parseCodexStream } from './codex-stream.pure.ts';

const lines = (...events: readonly unknown[]): string => events.map((event) => JSON.stringify(event)).join('\n');

const completed = (item: Readonly<Record<string, unknown>>) => ({ type: 'item.completed', item });

const DONE = { type: 'turn.completed', usage: {} };

describe('success cases', () => {
  it('passes when every message of the run is kept in order', () => {
    // ARRANGE
    const stdout = lines(
      completed({ type: 'agent_message', text: 'Reading the home.' }),
      completed({ type: 'agent_message', text: 'Which workflow?\n' }),
      DONE,
    );

    // ACT
    const parsed = parseCodexStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('Reading the home.\n\nWhich workflow?');
  });

  it('passes when a command counts as one tool call, without its output and its wrapper', () => {
    // ARRANGE
    const command = 'bash .agents/skills/refine/scripts/home.sh';
    const stdout = lines(
      { type: 'item.started', item: { id: 'a', type: 'command_execution', command } },
      completed({ id: 'a', type: 'command_execution', command, aggregated_output: 'State: ready', exit_code: 0 }),
      completed({ id: 'b', type: 'tool_call', tool: 'exec' }),
      DONE,
    );

    // ACT
    const parsed = parseCodexStream(stdout);

    // ASSERT
    expect(parsed.toolCalls).toEqual([{ name: 'command_execution', input: { command } }]);
  });
});

describe('failure cases', () => {
  it('fails when a failed turn hides its error', () => {
    // ARRANGE
    const stdout = lines({ type: 'turn.failed', error: { message: 'usage limit reached' } });

    // ACT
    const parsed = parseCodexStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('error: usage limit reached');
    expect(parsed.failure).toBe('usage limit reached');
  });

  it('fails when a run stopped before its turn ended has output', () => {
    // ARRANGE
    const stdout = lines(completed({ type: 'agent_message', text: 'Reading the home.' }));

    // ACT
    const parsed = parseCodexStream(stdout);

    // ASSERT
    expect(parsed).toEqual({ output: '', toolCalls: [] });
  });
});

describe('edge cases', () => {
  it('passes when lines that are not JSON objects are skipped', () => {
    // ARRANGE
    const stdout = `Reading additional input\n42\n${lines(completed({ type: 'agent_message', text: 'done' }), DONE)}`;

    // ACT
    const parsed = parseCodexStream(stdout);

    // ASSERT
    expect(parsed.output).toBe('done');
  });
});
