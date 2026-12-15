import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import { parseJsonObject } from './json-pointer.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Locator, Part, PartKey } from './part.types.ts';
import type { Reshaped } from './reshaped.types.ts';
import { splitLayout } from './text-layout.pure.ts';

type Pointed = Extract<Locator, { kind: 'json' | 'jsonItem' }>;

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const segmentsOf = (pointer: string): string[] =>
  pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));

const escaped = (segment: string): string => segment.replaceAll('~', '~0').replaceAll('/', '~1');

function documentOf(text: string | undefined, path: string): JsonObject | undefined {
  if (text === undefined) return undefined;
  try {
    return parseJsonObject(splitLayout(text).body, path);
  } catch {
    return undefined;
  }
}

interface Step {
  readonly pointer: string;
  readonly value: JsonValue;
}

function stepsOf(document: JsonObject, segments: readonly string[]): Step[] {
  const steps: Step[] = [];
  let at: JsonValue = document;
  let pointer = '';
  for (const segment of segments) {
    if (!isObject(at) || !Object.hasOwn(at, segment)) break;
    at = at[segment];
    pointer = `${pointer}/${escaped(segment)}`;
    steps.push({ pointer, value: at });
  }
  return steps;
}

const fits = (value: JsonValue, wanted: Reshaped['wanted']): boolean =>
  wanted === 'list' ? Array.isArray(value) : isObject(value);

function walk(document: JsonObject, { path, pointer, kind }: Pointed): Reshaped | undefined {
  const segments = segmentsOf(pointer);
  const containers = kind === 'json' ? segments.slice(0, -1) : segments;
  const wantedAt = (index: number): Reshaped['wanted'] =>
    kind === 'jsonItem' && index === containers.length - 1 ? 'list' : 'object';
  const steps = stepsOf(document, containers);
  const index = steps.findIndex((step, at) => !fits(step.value, wantedAt(at)));
  if (index < 0) return undefined;
  const misfit = steps[index];
  return { path, pointer: misfit.pointer, value: JSON.stringify(misfit.value), wanted: wantedAt(index) };
}

const isPointed = (locator: Locator): locator is Pointed => locator.kind === 'json' || locator.kind === 'jsonItem';

export function reshapedParts(
  parts: readonly Part[],
  textOf: (path: string) => string | undefined,
): ReadonlyMap<PartKey, Reshaped> {
  const found = new Map<PartKey, Reshaped>();
  for (const { key, locator } of parts) {
    if (!isPointed(locator)) continue;
    const document = documentOf(textOf(pathOf(locator)), locator.path);
    const reshaped = document === undefined ? undefined : walk(document, locator);
    if (reshaped !== undefined) found.set(key, reshaped);
  }
  return found;
}

export function reshapedLine({ path, pointer, value, wanted }: Reshaped): string {
  return wanted === 'object'
    ? `${path}: ${pointer} holds ${value}, not an object; update writes below it only into an object`
    : `${path}: ${pointer} holds ${value}, not a list; update adds items only to a list`;
}
