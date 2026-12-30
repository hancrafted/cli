import type { TicketFileMapping } from '../config/config.types.ts';
import { isRecord, valueAt } from '../config/shape.pure.ts';
import { visibleText } from '../text/visible-text.pure.ts';
import type { FileEntry } from './ticket-file.types.ts';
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

function titleOf(named: Named): string {
  const title = at(named, 'title');
  if (typeof title === 'string' && visibleText(title) !== '') return title;
  return refuse(named, 'title', 'must be a text that is not empty');
}

function bodyOf(named: Named): string {
  const body = at(named, 'body');
  return typeof body === 'string' ? body : refuse(named, 'body', 'must be a text');
}

const isText = (value: unknown): value is string => typeof value === 'string';

function labelsOf(named: Named): readonly string[] {
  const labels = at(named, 'labels') ?? [];
  const names = Array.isArray(labels) ? labels.map((label: unknown) => valueAt(label, 'name') ?? label) : [undefined];
  return names.every(isText) ? names : refuse(named, 'labels', 'must be a list of texts or of objects with "name"');
}

function commentsOf(named: Named): readonly TicketComment[] {
  const comments = at(named, 'comments') ?? [];
  if (!Array.isArray(comments)) return refuse(named, 'comments', 'must be a list');
  return comments.map((comment: unknown) => {
    const text = valueAt(comment, 'text') ?? valueAt(comment, 'body') ?? comment;
    if (!isText(text)) return refuse(named, 'comments', 'each comment must be a text or hold "text" or "body"');
    return { author: '', writtenAt: '', text };
  });
}

function namedTicket(id: string, named: Named): Ticket {
  const labels = labelsOf(named);
  return {
    id,
    title: titleOf(named),
    body: bodyOf(named),
    labels,
    ...(named.mapping.labels === undefined ? {} : { sentLabels: labels }),
    open: true,
    author: '',
    updatedAt: '',
    comments: commentsOf(named),
    ownComments: { count: 0 },
  };
}

const isName = (value: unknown): value is string | number =>
  typeof value === 'number'
    ? Number.isFinite(value)
    : isText(value) && visibleText(value) !== '' && !CONTROL_OR_BIDIRECTIONAL.test(value);

function idOf(document: unknown, index: number, mapping: TicketFileMapping | undefined): string {
  const value = mapping === undefined ? numberOf(document) : valueAt(document, mapping.id);
  if (isName(value)) return String(value);
  const key = JSON.stringify(mapping?.id ?? 'number');
  throw new Error(`ticket ${index + 1} of the file: ${key} must be a text without control characters, or a number`);
}

function entryOf(document: unknown, id: string, mapping: TicketFileMapping | undefined): FileEntry {
  try {
    return { id, ticket: mapping === undefined ? ticketFrom(document, id) : namedTicket(id, { document, mapping }) };
  } catch (error) {
    const title = valueAt(document, mapping?.title ?? 'title');
    return { id, title: isText(title) ? title : '', problem: error instanceof Error ? error.message : String(error) };
  }
}

function refuseUnusedNames(documents: readonly unknown[], mapping: TicketFileMapping): void {
  const problems = Object.entries(mapping)
    .filter(([, name]) => !documents.some((document) => isRecord(document) && Object.hasOwn(document, name)))
    .map(([key, name]) => `ticketFile.${key}: no ticket of the file has the key ${JSON.stringify(name)}`);
  if (problems.length > 0) throw new Error(problems.join('; '));
}

export function fileEntries(documents: readonly unknown[], mapping?: TicketFileMapping): readonly FileEntry[] {
  if (mapping !== undefined && documents.length > 0) refuseUnusedNames(documents, mapping);
  const ids = documents.map((document, index) => idOf(document, index, mapping));
  const twice = ids.find((id, index) => ids.indexOf(id) !== index);
  if (twice !== undefined) throw new Error(`the file holds two tickets with the id ${JSON.stringify(twice)}`);
  return documents.map((document, index) => entryOf(document, ids[index] ?? '', mapping));
}
