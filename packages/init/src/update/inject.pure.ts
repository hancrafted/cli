import { appendedText } from '../apply/append-lines.pure.ts';
import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import { blockSpan, renderBlock } from './block.pure.ts';
import type { BlockLocator } from './block.types.ts';
import { jsonPrinter, parseJsonObject, readPointer, skillPointer, writePointer } from './json-pointer.pure.ts';
import { LOCK_FILE } from './locator.pure.ts';
import type { Locator, TextLocator } from './part.types.ts';
import { splitLayout, withLayout } from './text-layout.pure.ts';

const TRAILING_NEWLINES = /\n*$/;
const LEADING_NEWLINES = /^\n+/;

type InFile = Exclude<TextLocator, { kind: 'file' | 'link' }>;
type Structured = Extract<Locator, { kind: 'json' | 'jsonItem' | 'skill' }>;
type JsonItem = Extract<Locator, { kind: 'jsonItem' }>;

const newlinesAt = (text: string, edge: RegExp): number => edge.exec(text)?.[0].length ?? 0;

function joinAround(before: string, after: string): string | undefined {
  const head = before.replace(TRAILING_NEWLINES, '');
  const tail = after.replace(LEADING_NEWLINES, '');
  if (!head || !tail) return head ? `${head}\n` : tail || undefined;
  const blank = Math.min(newlinesAt(before, TRAILING_NEWLINES), newlinesAt(after, LEADING_NEWLINES)) >= 2;
  return `${head}${blank ? '\n\n' : '\n'}${tail}`;
}

function removeBlock(locator: BlockLocator, body: string): string | undefined {
  const span = blockSpan(locator, body);
  if (!span) return body;
  return joinAround(body.slice(0, span.from), body.slice(span.to));
}

function injectBlock(locator: BlockLocator, body: string, text: string | undefined): string | undefined {
  if (text === undefined) return removeBlock(locator, body);
  const rendered = renderBlock(locator, text);
  const span = blockSpan(locator, body);
  if (span) return `${body.slice(0, span.from)}${rendered}${body.slice(span.to)}`;
  if (!body.trim()) return `${rendered}\n`;
  return `${body.replace(TRAILING_NEWLINES, '\n\n')}${rendered}\n`;
}

function injectLine(locator: Extract<Locator, { kind: 'line' }>, body: string, text: string | undefined): string {
  if (text !== undefined) return appendedText(body, [text]) ?? body;
  const wanted = locator.line.trim();
  return body
    .split('\n')
    .filter((line) => line.trim() !== wanted)
    .join('\n');
}

function memberList(document: JsonObject, locator: JsonItem): JsonValue[] | undefined {
  const members = readPointer(document, locator.pointer);
  if (members !== undefined && !Array.isArray(members))
    throw new Error(`${locator.path}: ${locator.pointer} is not an array`);
  return members;
}

function itemValue(document: JsonObject, locator: JsonItem, text: string | undefined): JsonValue[] | undefined {
  const members = memberList(document, locator);
  if (text !== undefined) return members?.includes(text) ? undefined : [...(members ?? []), text];
  return members?.includes(locator.item) ? members.filter((member) => member !== locator.item) : undefined;
}

function nextDocument(document: JsonObject, locator: Structured, text: string | undefined): JsonObject | undefined {
  if (locator.kind === 'jsonItem') {
    const members = itemValue(document, locator, text);
    return members && writePointer(document, locator.pointer, members);
  }
  const pointer = locator.kind === 'json' ? locator.pointer : skillPointer(locator.name);
  const value = text === undefined ? undefined : (JSON.parse(text) as JsonValue);
  const before = readPointer(document, pointer);
  if (JSON.stringify(before) === JSON.stringify(value)) return undefined;
  return writePointer(document, pointer, value);
}

function injectStructured(locator: Structured, body: string | undefined, text: string | undefined): string | undefined {
  const document = parseJsonObject(body, locator.kind === 'skill' ? LOCK_FILE : locator.path);
  const next = nextDocument(document, locator, text);
  return next ? jsonPrinter(body, document)(next) : body;
}

function injectInFile(locator: InFile, body: string | undefined, text: string | undefined): string | undefined {
  switch (locator.kind) {
    case 'block':
      return injectBlock(locator, body ?? '', text);
    case 'line':
      return injectLine(locator, body ?? '', text);
    default:
      return injectStructured(locator, body, text);
  }
}

function injectExisting(locator: InFile, fileText: string, text: string | undefined): string | undefined {
  const { layout, body } = splitLayout(fileText);
  const next = injectInFile(locator, body, text);
  if (next === body) return fileText;
  return next === undefined ? undefined : withLayout(next, layout);
}

export function inject(
  locator: TextLocator,
  fileText: string | undefined,
  text: string | undefined,
): string | undefined {
  if (locator.kind === 'file' || locator.kind === 'link') return text;
  if (fileText !== undefined) return injectExisting(locator, fileText, text);
  return text === undefined ? undefined : injectInFile(locator, undefined, text);
}
