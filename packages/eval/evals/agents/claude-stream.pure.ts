import { isRecord } from '../core/guards.pure.ts';
import type { ToolCall } from '../core/types.ts';

export interface ParsedRun {
  /** False when the CLI exposes no tool calls. Default true. */
  readonly toolCallsObserved?: boolean;
  readonly output: string;
  readonly toolCalls: readonly ToolCall[];
}

interface StreamEvent {
  readonly type?: string;
  readonly is_error?: boolean;
  readonly result?: string;
  readonly message?: { readonly content?: readonly { type?: string; name?: string; input?: unknown }[] };
}

const isStreamEvent = (value: unknown): value is StreamEvent => isRecord(value);

function parseLine(line: string): StreamEvent | undefined {
  try {
    const event: unknown = JSON.parse(line);
    return isStreamEvent(event) ? event : undefined;
  } catch {
    return undefined;
  }
}

const toolCallsOf = (event: StreamEvent): ToolCall[] =>
  event.type === 'assistant'
    ? (event.message?.content ?? []).flatMap((block) =>
        block.type === 'tool_use' && typeof block.name === 'string' ? [{ name: block.name, input: block.input }] : [],
      )
    : [];

export function parseClaudeStream(stdout: string): ParsedRun {
  const events = stdout
    .split('\n')
    .map(parseLine)
    .filter((event): event is StreamEvent => event !== undefined);
  const result = events.filter((event) => event.type === 'result').at(-1);
  const output = result?.is_error ? `error: ${result.result ?? ''}` : (result?.result ?? '');
  return { output, toolCalls: events.flatMap(toolCallsOf) };
}
