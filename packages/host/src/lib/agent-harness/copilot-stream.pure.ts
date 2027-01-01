import type { ToolCall } from '@hancrafted/kernel';

import type { ParsedRun } from './agent-cli.types.ts';
import { jsonLines, recordAt, textAt } from './json-lines.pure.ts';
import type { JsonRecord } from './json-lines.types.ts';

const toolCallsOf = (events: readonly JsonRecord[]): ToolCall[] =>
  events
    .filter((event) => event.type === 'tool.execution_start')
    .map((event) => recordAt(event, 'data'))
    .map((data) => ({ name: textAt(data, 'toolName'), input: data.arguments }));

const mainThreadMessages = (events: readonly JsonRecord[]): string =>
  events
    .filter((event) => event.type === 'assistant.message' && event.agentId === undefined)
    .map((event) => textAt(recordAt(event, 'data'), 'content').trim())
    .filter((text) => text !== '')
    .join('\n\n');

function outputOf(events: readonly JsonRecord[]): string {
  const end = events.findLast((event) => event.type === 'result');
  if (end === undefined) return '';
  if (end.exitCode === 0) return mainThreadMessages(events);
  const failure = events.findLast((event) => event.type === 'session.error') ?? {};
  return `error: ${textAt(recordAt(failure, 'data'), 'message')}`;
}

export function parseCopilotStream(stdout: string): ParsedRun {
  const events = jsonLines(stdout);
  return { output: outputOf(events), toolCalls: toolCallsOf(events) };
}
