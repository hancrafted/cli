import { globSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { at, callOf, listAt, stringsIn, textAt, typed } from './short-check-events.ts';
import type { SubagentAnswer } from './short-check-hosts.ts';

const startsSubagent = (event: unknown): boolean => at(event, 'item', 'tool') === 'spawn_agent';

export function codexTranscriptOf(events: readonly unknown[]): string | undefined {
  const [id] = events.filter(startsSubagent).flatMap((event) => listAt(event, 'item', 'receiver_thread_ids'));
  if (typeof id !== 'string') return undefined;
  const sessions = join(process.env['CODEX_HOME'] ?? join(homedir(), '.codex'), 'sessions');
  const [file = `no-session-of-${id}`] = globSync(`*/*/*/rollout-*-${id}.jsonl`, { cwd: sessions });
  return pathToFileURL(join(sessions, file)).href;
}

export const codexSubagentOutputsOf = (events: readonly unknown[]): string[] =>
  typed(events, 'response_item')
    .filter((event) => textAt(event, 'payload', 'type').endsWith('_call_output'))
    .flatMap((event) => stringsIn(at(event, 'payload', 'output')));

export function readCodexSubagent(events: readonly unknown[]): SubagentAnswer | undefined {
  if (codexTranscriptOf(events) === undefined) return undefined;
  const items = typed(events, 'response_item').map((event) => at(event, 'payload'));
  const textOf = (role: string): string =>
    typed(items, 'message')
      .filter((item) => at(item, 'role') === role)
      .flatMap((item) => listAt(item, 'content'))
      .map((block) => textAt(block, 'text'))
      .join('\n');
  return {
    messages: JSON.stringify(events.slice(0, events.findIndex(startsSubagent))),
    isTaskHidden: true,
    received: textOf('user'),
    text: textOf('assistant'),
    toolCalls: items
      .filter((item) => textAt(item, 'type').endsWith('_call'))
      .map((item) => callOf(textAt(item, 'name'), at(item, 'arguments') ?? at(item, 'input'))),
  };
}
