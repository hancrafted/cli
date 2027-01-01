import type { Checked, ConfigKey, NumberRange, ShapeChecks } from '@hancrafted/kernel';

import { isRecord } from '../document/record.pure.ts';

const ROOT = /^\/+$/;

function valid<Value>(value: Value): Checked<Value> {
  return { value, faults: [] };
}

export function invalid<Value>(standIn: Value, key: ConfigKey, wayOut: string): Checked<Value> {
  return { value: standIn, faults: [{ code: 'CONFIG_INVALID_VALUE', key, wayOut }] };
}

function rangeText({ least, most, whole }: NumberRange): string {
  if (least === most) return `${least}`;
  return `a ${whole ? 'whole ' : ''}number from ${least}${most === undefined ? '' : ` to ${most}`}`;
}

const isInside = (value: number, { least, most = Infinity, whole }: NumberRange): boolean =>
  Number.isFinite(value) && value >= least && value <= most && (!whole || Number.isInteger(value));

function record(value: unknown, key: ConfigKey, known: readonly string[] | 'any') {
  if (!isRecord(value)) return invalid({}, key, 'must be a map of keys');
  const unknown = known === 'any' ? [] : Object.keys(value).filter((name) => !known.includes(name));
  const wayOut = `is no key; known here: ${known === 'any' ? '' : known.toSorted().join(', ')}`;
  return {
    value,
    faults: unknown.map((name) => ({ code: 'CONFIG_UNRECOGNISED_KEY', key: [...key, name], wayOut })),
  };
}

function folderWayOut(value: unknown): string {
  if (typeof value !== 'string' || value === '') return 'must be a folder with a slash at its end, such as docs/';
  return ROOT.test(value)
    ? `"${value}" is the whole disk; name a folder of the project, such as docs/`
    : `"${value}" must end with a slash: ${value}/`;
}

function folder(value: unknown, key: ConfigKey, foundAt: ConfigKey = key): Checked<string> {
  if (typeof value === 'string' && value.endsWith('/') && !ROOT.test(value)) return valid(value);
  const wayOut = folderWayOut(value);
  return { value: '', faults: [{ code: 'CONFIG_INVALID_VALUE', key, foundAt, wayOut }] };
}

export const SHAPE_CHECKS: ShapeChecks = {
  record,
  folder,
  text: (value, key) => (typeof value === 'string' ? valid(value) : invalid('', key, 'must be text')),
  flag: (value, key) => (typeof value === 'boolean' ? valid(value) : invalid(false, key, 'must be true or false')),
  number: (value, key, range) =>
    typeof value === 'number' && isInside(value, range)
      ? valid(value)
      : invalid(range.least, key, `must be ${rangeText(range)}`),
  choice: (value, key, options) => {
    const chosen = options.find((option) => option === value);
    return chosen === undefined ? invalid(options[0], key, `must be one of ${options.join(', ')}`) : valid(chosen);
  },
  list: (value, key, item) => {
    if (!Array.isArray(value)) return invalid([], key, 'must be a list');
    const items = value.map((each: unknown, index) => item(each, [...key, index]));
    return { value: items.map((each) => each.value), faults: items.flatMap((each) => each.faults) };
  },
};
