import { formatJson } from '../plan/json-format.pure.ts';
import type { JsonObject, JsonValue } from '../plan/plan.types.ts';

const isObject = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const pointerSegment = (key: string): string => key.replaceAll('~', '~0').replaceAll('/', '~1');

function segmentsOf(pointer: string): string[] {
  if (!pointer.startsWith('/')) throw new Error(`json pointer "${pointer}" must start with /`);
  return pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));
}

export function parseJsonObject(text: string | undefined, label: string): JsonObject {
  if (text === undefined || text.trim() === '') return {};
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(text) as JsonValue;
  } catch (cause) {
    throw new Error(`${label}: not valid JSON, refusing to edit it`, { cause });
  }
  if (!isObject(parsed)) throw new Error(`${label}: JSON is not an object, refusing to edit it`);
  return parsed;
}

export function readPointer(document: JsonObject, pointer: string): JsonValue | undefined {
  let at: JsonValue | undefined = document;
  for (const segment of segmentsOf(pointer)) {
    if (!isObject(at) || !Object.hasOwn(at, segment)) return undefined;
    at = at[segment];
  }
  return at;
}

interface Cursor {
  readonly at: string;
  readonly segments: readonly string[];
}

function objectAt(node: JsonValue | undefined, at: string): JsonObject {
  if (node !== undefined && !isObject(node)) throw new Error(`${at} is not an object, refusing to write below it`);
  return { ...node };
}

function assign(object: JsonObject, key: string, value: JsonValue | undefined): JsonObject {
  if (value !== undefined) return { ...object, [key]: value };
  const { [key]: _removed, ...kept } = object;
  return kept;
}

function change(node: JsonValue | undefined, { at, segments }: Cursor, value: JsonValue | undefined): JsonObject {
  const [head, ...rest] = segments as [string, ...string[]];
  const object = objectAt(node, at);
  if (rest.length === 0) return assign(object, head, value);
  const child = Object.hasOwn(object, head) ? object[head] : undefined;
  if (child === undefined && value === undefined) return object;
  return { ...object, [head]: change(child, { at: `${at}/${head}`, segments: rest }, value) };
}

export const writePointer = (document: JsonObject, pointer: string, value: JsonValue | undefined): JsonObject =>
  change(document, { at: '', segments: segmentsOf(pointer) }, value);

const NEW_FILE_INDENT = '  ';
const FIRST_INDENT = /\n([ \t]+)\S/;

function indentOf(body: string, document: JsonObject): string {
  const found = FIRST_INDENT.exec(body)?.[1];
  if (found !== undefined) return found;
  return Object.keys(document).length === 0 ? NEW_FILE_INDENT : '';
}

export function jsonPrinter(body: string | undefined, document: JsonObject): (next: JsonObject) => string {
  if (body === undefined || body.trim() === '') return (next) => `${JSON.stringify(next, null, NEW_FILE_INDENT)}\n`;
  const ending = body.endsWith('\n') ? '\n' : '';
  if (formatJson(document).trimEnd() === body.trimEnd()) return (next) => `${formatJson(next).trimEnd()}${ending}`;
  const indent = indentOf(body, document);
  return (next) => `${JSON.stringify(next, null, indent)}${ending}`;
}

export const skillPointer = (name: string): string => `/skills/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
