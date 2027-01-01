import { isMap } from 'yaml';

import { parseConfig } from '../document/config-document.pure.ts';
import type { ConfigValues } from '../document/config-document.types.ts';
import { merged } from '../reading/merge.pure.ts';
import type { EditConfig, EditedKey, EditedValue, Source, Splice } from './edit.types.ts';
import { addedToEmptyPair, addedToMap, appendedToFile } from './missing-key.pure.ts';
import { valueSplices } from './present-key.pure.ts';
import { sourceOf, spliced } from './source.pure.ts';
import { isNothing, pairNamed } from './yaml-places.pure.ts';
import type { ConfigMap } from './yaml-places.types.ts';

const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const withValue = (values: ConfigValues, key: EditedKey, value: EditedValue): unknown =>
  merged(
    values,
    key.reduceRight<unknown>((held, name) => ({ [name]: held }), value),
  );

function splicesIn(source: Source, map: ConfigMap, entry: { key: EditedKey; value: EditedValue }): Splice[] {
  const [name, next, ...rest] = entry.key;
  const pair = pairNamed(map, name);
  if (pair === undefined) return addedToMap(source, map, entry);
  if (next === undefined) return valueSplices(source, pair, entry.value);
  const below = { key: [next, ...rest] as const, value: entry.value };
  if (isNothing(pair.value)) return [addedToEmptyPair(source, { map, pair }, below)];
  return isMap(pair.value) ? splicesIn(source, pair.value, below) : [];
}

export const editConfig: EditConfig = (text, key, value) => {
  const shownKey = key.join('.');
  const before = parseConfig(text);
  if (before.kind === 'broken') throw new Error(`${shownKey} cannot be set, because the config is broken`);
  const wanted = withValue(before.values, key, value);
  if (isSame(before.values, wanted)) return text;
  const source = sourceOf(text);
  const splices = isMap(before.root)
    ? splicesIn(source, before.root, { key, value })
    : [appendedToFile(source, key, value)];
  const edited = spliced(text, splices);
  const after = parseConfig(edited);
  if (after.kind === 'broken' || !isSame(after.values, wanted))
    throw new Error(`${shownKey} cannot be set without a change to another key; edit the config by hand`);
  return edited;
};
