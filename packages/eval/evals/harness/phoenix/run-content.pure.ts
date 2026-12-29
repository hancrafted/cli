import { isRecord } from '../guards.pure.ts';
import type { Judgement, RunRow, Span } from '../run-rows.types.ts';

type Attributes = Record<string, unknown>;

interface Message {
  readonly role: string;
  readonly content: string;
}

const TEXT = 'text/plain';
const JSON_TEXT = 'application/json';

const isMessage = (value: unknown): value is Message & Record<string, unknown> =>
  isRecord(value) && typeof value.role === 'string' && typeof value.content === 'string';

function messagesIn(prompt: string): readonly Message[] {
  try {
    const parsed: unknown = JSON.parse(prompt);
    return Array.isArray(parsed) && parsed.every(isMessage) ? parsed : [];
  } catch {
    return [];
  }
}

const messageAttributes = ({ role, content }: Message, index: number): [string, string][] => [
  [`llm.input_messages.${index}.message.role`, role],
  [`llm.input_messages.${index}.message.content`, content],
];

function judgeContent({ prompt, ...answer }: Judgement): Attributes {
  const messages = messagesIn(prompt);
  return {
    'openinference.span.kind': 'LLM',
    'input.value': prompt,
    'input.mime_type': messages.length > 0 ? JSON_TEXT : TEXT,
    'output.value': JSON.stringify(answer),
    'output.mime_type': JSON_TEXT,
    ...Object.fromEntries(messages.flatMap(messageAttributes)),
  };
}

const skillContent = ({ prompt, output, error }: RunRow): Attributes => ({
  'openinference.span.kind': 'AGENT',
  ...(prompt === undefined ? {} : { 'input.value': prompt, 'input.mime_type': TEXT }),
  'output.value': output || (error ?? ''),
  'output.mime_type': TEXT,
});

function contentOf({ attributes }: Span, row: RunRow): Attributes {
  const role = attributes['promptfoo.span.role'];
  if (role === 'target') return skillContent(row);
  if (role !== 'grader' || attributes['promptfoo.provider.id'] === undefined) return {};
  const [judgement, ...others] = row.graders.flatMap((grader) => grader.judgement ?? []);
  return judgement === undefined || others.length > 0 ? {} : judgeContent(judgement);
}

export function withRunContent(spans: readonly Span[], rows: readonly RunRow[]): Span[] {
  const rowByTrace = new Map(rows.map((row) => [row.traceId, row]));
  return spans.map((span) => {
    const row = rowByTrace.get(span.traceId);
    return row === undefined ? span : { ...span, attributes: { ...span.attributes, ...contentOf(span, row) } };
  });
}
