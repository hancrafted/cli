import type { AgentUsage, ToolCall } from '@hancrafted/kernel';
import type { ParsedRun } from './agent-cli.types.ts';
import { numberIn, sumOf, usageOf } from './agent-usage.pure.ts';
import { jsonLines, recordAt, textAt } from './json-lines.pure.ts';
import type { JsonRecord } from './json-lines.types.ts';

const everyStep = (events: readonly JsonRecord[]): JsonRecord[] =>
  events.filter((event) => event.event === 'step_update').map((event) => recordAt(event, 'step_update'));

const stepsOf = (events: readonly JsonRecord[]): JsonRecord[] => {
  const conversation = events.find((event) => event.event === 'init')?.conversation_id;
  return everyStep(events).filter((step) => step.conversation_id === conversation);
};

const isDone = (step: JsonRecord): boolean => step.state === 'DONE';

const toolCallsOf = (steps: readonly JsonRecord[]): ToolCall[] =>
  steps
    .filter((step) => step.step_type === 'tool' && isDone(step))
    .map((step) => ({ name: textAt(step, 'tool_name'), input: recordAt(step, 'tool_info').parameters }));

function messagesOf(steps: readonly JsonRecord[]): string[] {
  const replies = steps.filter((step) => step.step_type === 'agent_response');
  return replies.filter(isDone).map(({ step_index: index }) =>
    replies
      .filter((step) => step.step_index === index)
      .map((step) => textAt(step, 'text_delta'))
      .join('')
      .trim(),
  );
}

function everyMessage(steps: readonly JsonRecord[], finalMessage: string): string {
  const messages = messagesOf(steps).filter((message) => message !== '');
  const complete = messages.at(-1) === finalMessage ? messages : [...messages, finalMessage];
  return complete.join('\n\n').trim();
}

function outputOf(events: readonly JsonRecord[], steps: readonly JsonRecord[]): string {
  const end = events.findLast((event) => event.event === 'result');
  if (end === undefined) return '';
  const result = recordAt(end, 'result');
  if (result.status !== 'SUCCESS') return `error: ${textAt(result, 'error') || textAt(result, 'status')}`;
  const finalMessage = textAt(result, 'response').trim();
  return finalMessage === '' ? '' : everyMessage(steps, finalMessage);
}

function antigravityUsage(events: readonly JsonRecord[]): { readonly usage?: AgentUsage } {
  if (everyStep(events).length > stepsOf(events).length) return {};
  const end = events.findLast((event) => event.event === 'result') ?? {};
  const usage = recordAt(recordAt(end, 'result'), 'usage');
  return usageOf({
    inputTokens: sumOf([usage], 'input_tokens', 'cache_read_tokens'),
    cachedInputTokens: numberIn(usage.cache_read_tokens),
    outputTokens: numberIn(usage.output_tokens),
  });
}

function failureOf(events: readonly JsonRecord[]): Pick<ParsedRun, 'failure'> {
  const end = events.findLast((event) => event.event === 'result');
  const result = recordAt(end ?? {}, 'result');
  return end === undefined || result.status === 'SUCCESS'
    ? {}
    : { failure: textAt(result, 'error') || textAt(result, 'status') };
}

export function parseAntigravityStream(stdout: string): ParsedRun {
  const events = jsonLines(stdout);
  const steps = stepsOf(events);
  return {
    output: outputOf(events, steps),
    toolCalls: toolCallsOf(steps),
    ...antigravityUsage(events),
    ...failureOf(events),
  };
}
