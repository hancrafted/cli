import { visibleText } from '../text/visible-text.pure.ts';
import type { ShapeCheck, Keys } from './shape.types.ts';

const CONTROL_OR_BIDIRECTIONAL = /[\p{Cc}\p{Bidi_Control}]/u;

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const entriesOf = (value: unknown): readonly (readonly [string, unknown])[] =>
  isRecord(value) ? Object.entries(value) : [];

export const valueAt = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined);

const problem = (path: string, text: string): string => `${path === '' ? 'config' : path}: ${text}`;

const inside = (path: string, key: string): string => (path === '' ? key : `${path}.${key}`);

const must =
  (holds: (value: unknown) => boolean, text: string): ShapeCheck =>
  (value, path) =>
    holds(value) ? [] : [problem(path, text)];

export const filledText = must(
  (value) => typeof value === 'string' && value.trim() !== '',
  'must be a text that is not empty',
);

export const trueOrFalse = must((value) => typeof value === 'boolean', 'must be true or false');

export const textMatching = (pattern: RegExp, text: string): ShapeCheck =>
  must((value) => typeof value === 'string' && pattern.test(value), text);

export const oneOf = (...allowed: readonly string[]): ShapeCheck =>
  must(
    (value) => allowed.some((candidate) => candidate === value),
    `must be one of ${allowed.map((candidate) => JSON.stringify(candidate)).join(', ')}`,
  );

const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const DAYS_OF_MONTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const isLeapYear = (year: number): boolean => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

const daysOf = (year: number, month: number): number =>
  month === 2 && !isLeapYear(year) ? 28 : (DAYS_OF_MONTHS[month - 1] ?? 0);

const dayExists = ([year = 0, month = 0, day = 0]: readonly number[]): boolean =>
  day >= 1 && day <= daysOf(year, month);

const isDateTime = (value: unknown): boolean => {
  const parts = typeof value === 'string' ? DATE_TIME.exec(value) : null;
  if (parts === null || Number.isNaN(Date.parse(parts[0]))) return false;
  return dayExists(parts.slice(1, 4).map(Number));
};

export const dateTime = must(isDateTime, 'must be an ISO date and time with a time zone, such as 2026-12-30T10:00:00Z');

export const step = must((value) => value === 1 || value === 2, 'must be 1 or 2');

export const aNumber = must((value) => typeof value === 'number', 'must be a number');

export const ticketNumber = must(
  (value) => typeof value === 'number' && Number.isInteger(value) && value > 0,
  'must be the number of a ticket',
);

export const wholeAboveZero = must(
  (value) => typeof value === 'number' && Number.isInteger(value) && value > 0,
  'must be a whole number above 0',
);

export const anyText = must((value) => typeof value === 'string', 'must be a text');

export const listOf =
  (check: ShapeCheck): ShapeCheck =>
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
  (check: ShapeCheck, { filled = false } = {}): ShapeCheck =>
  (value, path) => {
    if (!isRecord(value)) return [problem(path, 'must be a map')];
    const entries = Object.entries(value);
    if (filled && entries.length === 0) return [problem(path, 'must not be empty')];
    return [
      ...nameProblems(Object.keys(value), path),
      ...entries.flatMap(([key, item]) => check(item, inside(path, key))),
    ];
  };

export const usageShape = mapOf(aNumber);

export const objectOf =
  ({ required, optional = {}, othersAllowed = false }: Keys): ShapeCheck =>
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
