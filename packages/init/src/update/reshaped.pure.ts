import type { JsonObject, JsonValue } from '../plan/plan.types.ts';
import type { CommandName } from './report.types.ts';
import { skillPointer } from './json-pointer.pure.ts';
import { pathOf } from './locator.pure.ts';
import type { Locator, Part, PartKey } from './part.types.ts';
import type { Reshaped } from './reshaped.types.ts';
import { splitLayout } from './text-layout.pure.ts';

type Pointed = Extract<Locator, { kind: 'json' | 'jsonItem' | 'skill' }>;

const isObject = (value: JsonValue): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const segmentsOf = (pointer: string): string[] =>
  pointer
    .slice(1)
    .split('/')
    .map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~'));

const escaped = (segment: string): string => segment.replaceAll('~', '~0').replaceAll('/', '~1');

type Parsed = { readonly root: JsonValue } | 'invalid' | undefined;

function parsedOf(text: string | undefined): Parsed {
  const body = text === undefined ? '' : splitLayout(text).body;
  if (body.trim() === '') return undefined;
  try {
    return { root: JSON.parse(body) as JsonValue };
  } catch {
    return 'invalid';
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

const pointerOf = (locator: Pointed): string =>
  locator.kind === 'skill' ? skillPointer(locator.name) : locator.pointer;

function walk(document: JsonObject, locator: Pointed): Reshaped | undefined {
  const { kind } = locator;
  const path = pathOf(locator);
  const segments = segmentsOf(pointerOf(locator));
  const containers = kind === 'jsonItem' ? segments : segments.slice(0, -1);
  const wantedAt = (index: number): Reshaped['wanted'] =>
    kind === 'jsonItem' && index === containers.length - 1 ? 'list' : 'object';
  const steps = stepsOf(document, containers);
  const index = steps.findIndex((step, at) => !fits(step.value, wantedAt(at)));
  if (index < 0) return undefined;
  const misfit = steps[index];
  return { path, pointer: misfit.pointer, value: JSON.stringify(misfit.value), wanted: wantedAt(index) };
}

const isPointed = (locator: Locator): locator is Pointed =>
  locator.kind === 'json' || locator.kind === 'jsonItem' || locator.kind === 'skill';

function misfitOf(parsed: Parsed, locator: Pointed): Reshaped | undefined {
  const path = pathOf(locator);
  if (parsed === undefined) return undefined;
  if (parsed === 'invalid') return { path, pointer: '', value: '', wanted: 'json' };
  if (!isObject(parsed.root)) return { path, pointer: '', value: JSON.stringify(parsed.root), wanted: 'object' };
  return walk(parsed.root, locator);
}

export function reshapedParts(
  parts: readonly Part[],
  textOf: (path: string) => string | undefined,
): ReadonlyMap<PartKey, Reshaped> {
  const found = new Map<PartKey, Reshaped>();
  for (const { key, locator } of parts) {
    if (!isPointed(locator)) continue;
    const reshaped = misfitOf(parsedOf(textOf(pathOf(locator))), locator);
    if (reshaped !== undefined) found.set(key, reshaped);
  }
  return found;
}

export function reshapedLine({ path, pointer, value, wanted }: Reshaped, command: CommandName): string {
  const where = pointer === '' ? 'the root' : pointer;
  if (wanted === 'json') return `${path} is not valid JSON; ${command} writes into it only once it parses`;
  return wanted === 'object'
    ? `${path}: ${where} holds ${value}, not an object; ${command} writes below it only into an object`
    : `${path}: ${where} holds ${value}, not a list; ${command} adds items only to a list`;
}
