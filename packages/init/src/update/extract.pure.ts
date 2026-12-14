import { marker } from '../apply/managed-block.pure.ts';
import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import { parseJsonObject, readPointer, skillPointer } from './json-pointer.pure.ts';
import { LOCK_FILE } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

const NEWLINES = /^(?:\r?\n)+|(?:\r?\n)+$/g;

type Structured = Extract<Locator, { kind: 'json' | 'jsonItem' | 'skill' }>;

function asJson(text: string): JsonObject | undefined {
  try {
    return parseJsonObject(text, LOCK_FILE);
  } catch {
    return undefined;
  }
}

const stringify = (value: JsonValue | undefined): string | undefined =>
  value === undefined ? undefined : JSON.stringify(value);

function extractBlock(locator: Extract<Locator, { kind: 'block' }>, fileText: string): string | undefined {
  const begin = marker(locator, 'begin');
  const end = marker(locator, 'end');
  const from = fileText.indexOf(begin);
  const to = fileText.indexOf(end);
  if (from === -1 || to < from) return undefined;
  return fileText.slice(from + begin.length, to).replace(NEWLINES, '');
}

function extractLine(locator: Extract<Locator, { kind: 'line' }>, fileText: string): string | undefined {
  const wanted = locator.line.trim();
  return fileText.split('\n').some((line) => line.trim() === wanted) ? wanted : undefined;
}

function extractStructured(locator: Structured, fileText: string): string | undefined {
  const document = asJson(fileText);
  if (!document) return undefined;
  if (locator.kind === 'json') return stringify(readPointer(document, locator.pointer));
  if (locator.kind === 'skill') return stringify(readPointer(document, skillPointer(locator.name)));
  const members = readPointer(document, locator.pointer);
  return Array.isArray(members) && members.includes(locator.item) ? locator.item : undefined;
}

export function extract(locator: Locator, fileText: string | undefined): string | undefined {
  if (fileText === undefined) return undefined;
  switch (locator.kind) {
    case 'file':
    case 'link':
      return fileText;
    case 'block':
      return extractBlock(locator, fileText);
    case 'line':
      return extractLine(locator, fileText);
    default:
      return extractStructured(locator, fileText);
  }
}
