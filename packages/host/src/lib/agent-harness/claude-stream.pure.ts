import type { AgentUsage, ToolCall } from '@hancrafted/kernel';
import type { ParsedRun } from './agent-cli.types.ts';
import { modelsIn, numberIn, recordsIn, sumOf, usageOf } from './agent-usage.pure.ts';
import { isRecord } from './guards.pure.ts';

interface StreamEvent {
  readonly type?: string;
  readonly subtype?: string;
  readonly is_error?: boolean;
  readonly result?: string;
  readonly total_cost_usd?: unknown;
  readonly modelUsage?: unknown;
  readonly parent_tool_use_id?: string | null;
  readonly message?: {
    readonly model?: string;
    readonly content?: readonly { type?: string; name?: string; input?: unknown; text?: string }[];
  };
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

const mainThreadTextsOf = (event: StreamEvent): string[] =>
  event.type === 'assistant' && typeof event.parent_tool_use_id !== 'string'
    ? (event.message?.content ?? []).flatMap((block) =>
        block.type === 'text' && typeof block.text === 'string' ? [block.text.trim()] : [],
      )
    : [];

function everyMessage(events: readonly StreamEvent[], finalMessage: string): string {
  const messages = events.flatMap(mainThreadTextsOf);
  const complete = messages.at(-1) === finalMessage.trim() ? messages : [...messages, finalMessage.trim()];
  return complete.filter((message) => message !== '').join('\n\n');
}

function outputOf(events: readonly StreamEvent[]): string {
  const result = events.findLast((event) => event.type === 'result');
  if (result === undefined) return '';
  const finalMessage = result.result ?? '';
  return result.is_error ? `error: ${finalMessage}` : everyMessage(events, finalMessage);
}

function claudeUsage(events: readonly StreamEvent[]): { readonly usage?: AgentUsage } {
  const result = events.findLast((event) => event.type === 'result');
  const models = recordsIn(result?.modelUsage);
  if (models.length === 0) return {};
  return usageOf({
    inputTokens: sumOf(models, 'inputTokens', 'cacheReadInputTokens', 'cacheCreationInputTokens'),
    cachedInputTokens: sumOf(models, 'cacheReadInputTokens'),
    outputTokens: sumOf(models, 'outputTokens'),
    costDollars: numberIn(result?.total_cost_usd),
  });
}

const eventsOf = (stdout: string): readonly StreamEvent[] =>
  stdout
    .split('\n')
    .map(parseLine)
    .filter((event): event is StreamEvent => event !== undefined);

function failureOf(events: readonly StreamEvent[]): Pick<ParsedRun, 'failure'> {
  const end = events.findLast((event) => event.type === 'result');
  return end?.is_error ? { failure: end.result || end.subtype || 'the run ended with an error' } : {};
}

const MODEL_OF_A_MESSAGE_BY_THE_CLI = '<synthetic>';

const isModelOutput = ({ type, message }: StreamEvent): boolean =>
  type === 'assistant' &&
  message?.model !== MODEL_OF_A_MESSAGE_BY_THE_CLI &&
  (message?.content ?? []).some(({ text }) => text?.trim() !== '');

export const claudeModelAnswered = (stdout: string): boolean => eventsOf(stdout).some(isModelOutput);

export function parseClaudeStream(stdout: string): ParsedRun {
  const events = eventsOf(stdout);
  return {
    output: outputOf(events),
    toolCalls: events.flatMap(toolCallsOf),
    ...claudeUsage(events),
    ...modelsIn(events.findLast((event) => event.type === 'result')?.modelUsage),
    ...failureOf(events),
  };
}
