import type { TicketFileMapping } from '../config/config.types.ts';
import { isRecord, valueAt } from '../config/shape.pure.ts';
import { visibleText } from '../text/visible-text.pure.ts';
import type { FileEntry, FileFormat } from './ticket-file.types.ts';
import { numberOf, ticketFrom } from './ticket-json.pure.ts';
import type { Ticket, TicketComment } from './ticket.types.ts';

const CONTROL_OR_BIDIRECTIONAL = /[\p{Cc}\p{Bidi_Control}]/u;

interface Named {
  readonly document: unknown;
  readonly mapping: TicketFileMapping;
}

type Key = keyof TicketFileMapping;

const at = ({ document, mapping }: Named, key: Key): unknown =>
  mapping[key] === undefined ? undefined : valueAt(document, mapping[key]);

function refuse({ mapping }: Named, key: Key, must: string): never {
  throw new Error(`${mapping[key]}: ${must}`);
}

function textAt(named: Named, key: Key): string {
  const value = at(named, key) ?? '';
  return typeof value === 'string' ? value : refuse(named, key, 'must be a text');
}

function titleOf(named: Named): string {
  const title = at(named, 'title');
  if (typeof title === 'string' && visibleText(title) !== '') return title;
  return refuse(named, 'title', 'must be a text that is not empty');
}

function bodyOf(named: Named): string {
  const body = at(named, 'body');
  return typeof body === 'string' ? body : refuse(named, 'body', 'must be a text');
}

const isTexts = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((each) => typeof each === 'string');

function labelsOf(named: Named, waitingLabel: string): readonly string[] {
  if (named.mapping.labels === undefined) return [waitingLabel];
  const labels = at(named, 'labels') ?? [];
  return isTexts(labels) ? labels : refuse(named, 'labels', 'must be a list of texts');
}

function commentsOf(named: Named): readonly TicketComment[] {
  const comments = at(named, 'comments') ?? [];
  if (!Array.isArray(comments)) return refuse(named, 'comments', 'must be a list');
  return comments.map((comment: unknown) => {
    const text = isRecord(comment) ? comment.text : comment;
    if (typeof text !== 'string') return refuse(named, 'comments', 'each comment must be a text or hold "text"');
    return { author: '', writtenAt: '', text };
  });
}

const isOpen = (named: Named): boolean =>
  named.mapping.state === undefined || ['', 'open'].includes(textAt(named, 'state').toLowerCase());

const namedTicket = (id: string, named: Named, waitingLabel: string): Ticket => ({
  id,
  title: titleOf(named),
  body: bodyOf(named),
  labels: labelsOf(named, waitingLabel),
  open: isOpen(named),
  author: textAt(named, 'author'),
  updatedAt: textAt(named, 'updatedAt'),
  comments: commentsOf(named),
  ownComments: { count: 0 },
});

const isName = (value: unknown): value is string | number =>
  typeof value === 'number'
    ? Number.isFinite(value)
    : typeof value === 'string' && visibleText(value) !== '' && !CONTROL_OR_BIDIRECTIONAL.test(value);

function idOf(document: unknown, index: number, { mapping }: FileFormat): string {
  const value = mapping === undefined ? numberOf(document) : valueAt(document, mapping.id);
  if (isName(value)) return String(value);
  const key = JSON.stringify(mapping?.id ?? 'number');
  throw new Error(`ticket ${index + 1} of the file: ${key} must be a text without control characters, or a number`);
}

function entryOf(document: unknown, id: string, { mapping, waitingLabel }: FileFormat): FileEntry {
  try {
    const ticket =
      mapping === undefined ? ticketFrom(document, id) : namedTicket(id, { document, mapping }, waitingLabel);
    return { id, ticket };
  } catch (error) {
    return { id, problem: error instanceof Error ? error.message : String(error) };
  }
}

export function fileEntries(documents: readonly unknown[], format: FileFormat): readonly FileEntry[] {
  const ids = documents.map((document, index) => idOf(document, index, format));
  const twice = ids.find((id, index) => ids.indexOf(id) !== index);
  if (twice !== undefined) throw new Error(`the file holds two tickets with the id ${JSON.stringify(twice)}`);
  return documents.map((document, index) => entryOf(document, ids[index] ?? '', format));
}
