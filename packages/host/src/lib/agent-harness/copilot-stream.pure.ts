import type { AgentUsage, ToolCall } from '@hancrafted/kernel';
import type { ParsedRun } from './agent-cli.types.ts';
import { modelsIn, numberIn, recordsIn, sumOf, usageOf } from './agent-usage.pure.ts';
import { jsonLines, jsonRecord, recordAt, textAt } from './json-lines.pure.ts';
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

function copilotUsage(events: readonly JsonRecord[], usageReport = ''): { readonly usage?: AgentUsage } {
  const report = jsonRecord(usageReport) ?? {};
  const models = recordsIn(report.modelMetrics).map((model) => recordAt(model, 'usage'));
  const end = events.findLast((event) => event.type === 'result') ?? {};
  return usageOf({
    inputTokens: sumOf(models, 'inputTokens'),
    cachedInputTokens: sumOf(models, 'cacheReadTokens'),
    outputTokens: sumOf(models, 'outputTokens'),
    premiumRequests: numberIn(report.totalPremiumRequestCost) ?? numberIn(recordAt(end, 'usage').premiumRequests),
  });
}

function failureOf(events: readonly JsonRecord[]): Pick<ParsedRun, 'failure'> {
  const error = events.findLast((event) => event.type === 'session.error' && event.agentId === undefined);
  const end = events.findLast((event) => event.type === 'result');
  if (error !== undefined) {
    return { failure: textAt(recordAt(error, 'data'), 'message') || 'the session reported an error' };
  }
  return end === undefined || end.exitCode === 0
    ? {}
    : { failure: `the session ended with code ${JSON.stringify(end.exitCode)}` };
}

const MODEL_TEXT_KEYS = ['content', 'deltaContent', 'inputDelta'];

function isModelOutput(event: JsonRecord): boolean {
  if (!textAt(event, 'type').startsWith('assistant.')) return false;
  const data = recordAt(event, 'data');
  const requested = Array.isArray(data.toolRequests) && data.toolRequests.length > 0;
  return requested || MODEL_TEXT_KEYS.some((key) => textAt(data, key).trim() !== '');
}

export const copilotModelAnswered = (stdout: string): boolean => jsonLines(stdout).some(isModelOutput);

export function parseCopilotStream(stdout: string, usageReport?: string): ParsedRun {
  const events = jsonLines(stdout);
  return {
    output: outputOf(events),
    toolCalls: toolCallsOf(events),
    ...copilotUsage(events, usageReport),
    ...modelsIn(jsonRecord(usageReport ?? '')?.modelMetrics),
    ...failureOf(events),
  };
}
