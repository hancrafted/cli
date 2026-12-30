import type { AgentUsage, ToolCall } from '@hancrafted/kernel';
import type { ParsedRun } from './agent-cli.types.ts';
import { numberIn, usageOf } from './agent-usage.pure.ts';
import { jsonLines, recordAt, textAt } from './json-lines.pure.ts';
import type { JsonRecord } from './json-lines.types.ts';

const NOT_A_TOOL_CALL: ReadonlySet<string> = new Set(['agent_message', 'reasoning', 'todo_list', 'error', 'tool_call']);

const completedItems = (events: readonly JsonRecord[]): JsonRecord[] =>
  events.filter((event) => event.type === 'item.completed').map((event) => recordAt(event, 'item'));

const RESULT_FIELDS: ReadonlySet<string> = new Set(['id', 'type', 'status', 'exit_code', 'aggregated_output']);

const inputOf = (item: JsonRecord): JsonRecord =>
  Object.fromEntries(Object.entries(item).filter(([key]) => !RESULT_FIELDS.has(key)));

const toolCallsOf = (items: readonly JsonRecord[]): ToolCall[] =>
  items
    .filter((item) => !NOT_A_TOOL_CALL.has(textAt(item, 'type')))
    .map((item) => ({ name: textAt(item, 'type'), input: inputOf(item) }));

const messagesOf = (items: readonly JsonRecord[]): string =>
  items
    .filter((item) => item.type === 'agent_message')
    .map((item) => textAt(item, 'text').trim())
    .filter((text) => text !== '')
    .join('\n\n');

function outputOf(events: readonly JsonRecord[], items: readonly JsonRecord[]): string {
  const end = events.findLast((event) => event.type === 'turn.completed' || event.type === 'turn.failed');
  if (end === undefined) return '';
  return end.type === 'turn.failed' ? `error: ${textAt(recordAt(end, 'error'), 'message')}` : messagesOf(items);
}

const SUBAGENT_ITEM = 'collab_tool_call';

function codexUsage(events: readonly JsonRecord[], items: readonly JsonRecord[]): { readonly usage?: AgentUsage } {
  if (items.some((item) => item.type === SUBAGENT_ITEM)) return {};
  const usage = recordAt(events.findLast((event) => event.type === 'turn.completed') ?? {}, 'usage');
  return usageOf({
    inputTokens: numberIn(usage.input_tokens),
    cachedInputTokens: numberIn(usage.cached_input_tokens),
    outputTokens: numberIn(usage.output_tokens),
  });
}

function failureOf(events: readonly JsonRecord[]): Pick<ParsedRun, 'failure'> {
  const end = events.findLast((event) => event.type === 'turn.completed' || event.type === 'turn.failed');
  return end?.type === 'turn.failed' ? { failure: textAt(recordAt(end, 'error'), 'message') || 'the turn failed' } : {};
}

export function parseCodexStream(stdout: string): ParsedRun {
  const events = jsonLines(stdout);
  const items = completedItems(events);
  return {
    output: outputOf(events, items),
    toolCalls: toolCallsOf(items),
    ...codexUsage(events, items),
    ...failureOf(events),
  };
}
