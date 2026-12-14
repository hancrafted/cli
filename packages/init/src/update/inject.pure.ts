import { appendedText } from '../apply/append-lines.pure.ts';
import { applyManagedBlock, marker } from '../apply/managed-block.pure.ts';
import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import { parseJsonObject, printJson, readPointer, skillPointer, writePointer } from './json-pointer.pure.ts';
import { LOCK_FILE } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

const TRAILING_NEWLINES = /[\r\n]*$/;
const LEADING_NEWLINES = /^[\r\n]+/;

type Block = Extract<Locator, { kind: 'block' }>;
type Structured = Extract<Locator, { kind: 'json' | 'jsonItem' | 'skill' }>;

interface Span {
  readonly from: number;
  readonly to: number;
}

function locate(locator: Block, fileText: string): Span | undefined {
  const begin = marker(locator, 'begin');
  const end = marker(locator, 'end');
  const from = fileText.indexOf(begin);
  const to = fileText.indexOf(end);
  if (from === -1 && to === -1) return undefined;
  if (from === -1 || to < from) throw new Error(`managed block: unpaired "${begin}" / "${end}" markers`);
  return { from, to: to + end.length };
}

function joinAround(before: string, after: string): string {
  if (!before && !after) return '';
  return before && after ? `${before}\n\n${after}` : `${before}${after}\n`;
}

function removeBlock(locator: Block, fileText: string): string {
  const span = locate(locator, fileText);
  if (!span) return fileText;
  return joinAround(
    fileText.slice(0, span.from).replace(TRAILING_NEWLINES, ''),
    fileText.slice(span.to).replace(LEADING_NEWLINES, ''),
  );
}

function injectBlock(locator: Block, fileText: string | undefined, text: string | undefined): string {
  if (text === undefined) return removeBlock(locator, fileText ?? '');
  return applyManagedBlock(fileText, { body: text, comment: locator.comment, name: locator.name });
}

function injectLine(
  locator: Extract<Locator, { kind: 'line' }>,
  fileText: string | undefined,
  text: string | undefined,
): string {
  const existing = fileText ?? '';
  if (text !== undefined) return appendedText(existing, [text]) ?? existing;
  const wanted = locator.line.trim();
  return existing
    .split('\n')
    .filter((line) => line.trim() !== wanted)
    .join('\n');
}

function memberList(document: JsonObject, locator: Extract<Locator, { kind: 'jsonItem' }>): JsonValue[] | undefined {
  const members = readPointer(document, locator.pointer);
  if (members !== undefined && !Array.isArray(members))
    throw new Error(`${locator.path}: ${locator.pointer} is not an array`);
  return members;
}

function injectItem(
  document: JsonObject,
  locator: Extract<Locator, { kind: 'jsonItem' }>,
  text: string | undefined,
): string {
  const members = memberList(document, locator);
  if (text !== undefined) {
    const present = members ?? [];
    return printJson(writePointer(document, locator.pointer, present.includes(text) ? present : [...present, text]));
  }
  if (members === undefined) return printJson(document);
  return printJson(
    writePointer(
      document,
      locator.pointer,
      members.filter((member) => member !== locator.item),
    ),
  );
}

function injectValue(document: JsonObject, pointer: string, text: string | undefined): string {
  const value = text === undefined ? undefined : (JSON.parse(text) as JsonValue);
  return printJson(writePointer(document, pointer, value));
}

function injectStructured(locator: Structured, fileText: string | undefined, text: string | undefined): string {
  const document = parseJsonObject(fileText, locator.kind === 'skill' ? LOCK_FILE : locator.path);
  if (locator.kind === 'jsonItem') return injectItem(document, locator, text);
  return injectValue(document, locator.kind === 'json' ? locator.pointer : skillPointer(locator.name), text);
}

export function inject(locator: Locator, fileText: string | undefined, text: string | undefined): string {
  switch (locator.kind) {
    case 'file':
    case 'link':
      return text ?? '';
    case 'block':
      return injectBlock(locator, fileText, text);
    case 'line':
      return injectLine(locator, fileText, text);
    default:
      return injectStructured(locator, fileText, text);
  }
}
