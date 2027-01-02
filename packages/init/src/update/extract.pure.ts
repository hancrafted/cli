import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import { blockBody, blockSpan } from './block.pure.ts';
import { inject } from './inject.pure.ts';
import { parseJsonObject, readPointer, skillPointer } from './json-pointer.pure.ts';
import { LOCK_FILE } from './locator.pure.ts';
import type { Locator, TextLocator } from './part.types.ts';
import { splitLayout } from './text-layout.pure.ts';
import { withoutTopLevelText } from './yaml-text.pure.ts';

type InFile = Exclude<TextLocator, { kind: 'file' | 'link' }>;
type FileLocator = Extract<Locator, { kind: 'file' }>;
type Structured = Extract<Locator, { kind: 'json' | 'jsonItem' | 'skill' }>;

function asJson(body: string): JsonObject | undefined {
  try {
    return parseJsonObject(body, LOCK_FILE);
  } catch {
    return undefined;
  }
}

const stringify = (value: JsonValue | undefined): string | undefined =>
  value === undefined ? undefined : JSON.stringify(value);

function extractBlock(locator: Extract<Locator, { kind: 'block' }>, body: string): string | undefined {
  const span = blockSpan(locator, body);
  return span && blockBody(body, span);
}

function extractLine(locator: Extract<Locator, { kind: 'line' }>, body: string): string | undefined {
  const wanted = locator.line.trim();
  return body.split('\n').some((line) => line.trim() === wanted) ? wanted : undefined;
}

function extractStructured(locator: Structured, body: string): string | undefined {
  const document = asJson(body);
  if (!document) return undefined;
  if (locator.kind === 'json') return stringify(readPointer(document, locator.pointer));
  if (locator.kind === 'skill') return stringify(readPointer(document, skillPointer(locator.name)));
  const members = readPointer(document, locator.pointer);
  return Array.isArray(members) && members.includes(locator.item) ? locator.item : undefined;
}

function extractInFile(locator: InFile, body: string): string | undefined {
  switch (locator.kind) {
    case 'block':
      return extractBlock(locator, body);
    case 'line':
      return extractLine(locator, body);
    default:
      return extractStructured(locator, body);
  }
}

function withoutNested({ nested = [] }: FileLocator, fileText: string): string {
  try {
    return nested.reduce(
      (text, inner) =>
        inner.kind === 'yaml' ? withoutTopLevelText(text, inner.pointer) : (inject(inner, text, undefined) ?? ''),
      fileText,
    );
  } catch {
    return fileText;
  }
}

export function extract(locator: TextLocator, fileText: string | undefined): string | undefined {
  if (fileText === undefined) return undefined;
  if (locator.kind === 'file') return withoutNested(locator, fileText);
  if (locator.kind === 'link') return fileText;
  return extractInFile(locator, splitLayout(fileText).body);
}
