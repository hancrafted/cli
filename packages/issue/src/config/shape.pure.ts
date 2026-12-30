import { visibleText } from '../text/visible-text.pure.ts';
import type { Check, Keys } from './shape.types.ts';

const CONTROL_OR_BIDIRECTIONAL = /[\p{Cc}\p{Bidi_Control}]/u;

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const entriesOf = (value: unknown): readonly (readonly [string, unknown])[] =>
  isRecord(value) ? Object.entries(value) : [];

export const valueAt = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined);

const problem = (path: string, text: string): string => `${path === '' ? 'config' : path}: ${text}`;

const inside = (path: string, key: string): string => (path === '' ? key : `${path}.${key}`);

const must =
  (holds: (value: unknown) => boolean, text: string): Check =>
  (value, path) =>
    holds(value) ? [] : [problem(path, text)];

export const filledText = must(
  (value) => typeof value === 'string' && value.trim() !== '',
  'must be a text that is not empty',
);

export const trueOrFalse = must((value) => typeof value === 'boolean', 'must be true or false');

export const textMatching = (pattern: RegExp, text: string): Check =>
  must((value) => typeof value === 'string' && pattern.test(value), text);

export const oneOf = (...allowed: readonly string[]): Check =>
  must(
    (value) => allowed.some((candidate) => candidate === value),
    `must be one of ${allowed.map((candidate) => JSON.stringify(candidate)).join(', ')}`,
  );

export const anyText = must((value) => typeof value === 'string', 'must be a text');

export const listOf =
  (check: Check): Check =>
  (value, path) =>
    Array.isArray(value)
      ? value.flatMap((item, index) => check(item, `${path}[${index}]`))
      : [problem(path, 'must be a list')];

const nameProblems = (names: readonly string[], path: string): readonly string[] =>
  names
    .filter((name) => visibleText(name) === '' || CONTROL_OR_BIDIRECTIONAL.test(name))
    .map((name) =>
      problem(path, `the name ${JSON.stringify(name)} is blank or holds a control or bidirectional character`),
    );

export const mapOf =
  (check: Check, { filled = false } = {}): Check =>
  (value, path) => {
    if (!isRecord(value)) return [problem(path, 'must be a map')];
    const entries = Object.entries(value);
    if (filled && entries.length === 0) return [problem(path, 'must not be empty')];
    return [
      ...nameProblems(Object.keys(value), path),
      ...entries.flatMap(([key, item]) => check(item, inside(path, key))),
    ];
  };

export const objectOf =
  ({ required, optional = {}, othersAllowed = false }: Keys): Check =>
  (value, path) => {
    if (!isRecord(value)) return [problem(path, 'must be a map')];
    const known = { ...required, ...optional };
    const unknown = Object.keys(value)
      .filter((key) => !othersAllowed && !Object.hasOwn(known, key))
      .map((key) => problem(path, `unknown key ${JSON.stringify(key)}`));
    const checked = Object.entries(known)
      .filter(([key]) => Object.hasOwn(required, key) || Object.hasOwn(value, key))
      .flatMap(([key, check]) => check(valueAt(value, key), inside(path, key)));
    return [...unknown, ...checked];
  };
