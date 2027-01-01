import type { EditConfig, EditedKey, EditedValue } from '@hancrafted/kernel';
import { isMap, Lexer } from 'yaml';

import { parseConfig } from '../document/config-document.pure.ts';
import type { ConfigValues } from '../document/config-document.types.ts';
import { merged, ownValue } from '../reading/merge.pure.ts';
import type { Source, Splice } from './edit.types.ts';
import { addedToEmptyPair, addedToMap, appendedToFile } from './missing-key.pure.ts';
import { valueSplices } from './present-key.pure.ts';
import { sourceOf, spliced } from './source.pure.ts';
import { isNothing, pairNamed } from './yaml-places.pure.ts';
import type { ConfigMap } from './yaml-places.types.ts';

const BYTE_ORDER_MARK = '\uFEFF';

const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const commentsIn = (text: string): string[] => [...new Lexer().lex(text)].filter((token) => token.startsWith('#'));

const withValue = (values: ConfigValues, key: EditedKey, value: EditedValue): unknown =>
  merged(
    values,
    key.reduceRight<unknown>((held, name) => ({ [name]: held }), value),
  );

function losesItems(values: ConfigValues, key: EditedKey, value: EditedValue): boolean {
  const held = key.reduce<unknown>((found, name) => ownValue(found, name), values);
  return Array.isArray(held) && Array.isArray(value) && !isSame(held, value.slice(0, held.length));
}

function splicesIn(source: Source, map: ConfigMap, entry: { key: EditedKey; value: EditedValue }): Splice[] {
  const [name, next, ...rest] = entry.key;
  const pair = pairNamed(map, name);
  if (pair === undefined) return addedToMap(source, map, entry);
  if (next === undefined) return valueSplices(source, pair, entry.value);
  const below = { key: [next, ...rest] as const, value: entry.value };
  if (isNothing(pair.value)) return [addedToEmptyPair(source, { map, pair }, below)];
  return isMap(pair.value) ? splicesIn(source, pair.value, below) : [];
}

function problemOf(text: string, result: string, wanted: unknown): string | undefined {
  const after = parseConfig(result);
  if (after.kind === 'broken' || !isSame(after.values, wanted))
    return 'without a change to another key; edit the config by hand';
  return isSame(commentsIn(text), commentsIn(result))
    ? undefined
    : 'without the loss of a comment; move the comment above the key';
}

function edited(text: string, key: EditedKey, value: EditedValue): string {
  const shownKey = key.join('.');
  const before = parseConfig(text);
  if (before.kind === 'broken') throw new Error(`${shownKey} cannot be set, because the config is broken`);
  const wanted = withValue(before.values, key, value);
  if (isSame(before.values, wanted)) return text;
  if (losesItems(before.values, key, value))
    throw new Error(`${shownKey} can only get new items behind the ones it has; edit the config by hand`);
  const source = sourceOf(text);
  const splices = isMap(before.root)
    ? splicesIn(source, before.root, { key, value })
    : [appendedToFile(source, key, value)];
  const result = spliced(text, splices);
  const problem = problemOf(text, result, wanted);
  if (problem !== undefined) throw new Error(`${shownKey} cannot be set ${problem}`);
  return result;
}

export const editConfig: EditConfig = (text, key, value) =>
  text.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK + edited(text.slice(1), key, value) : edited(text, key, value);
