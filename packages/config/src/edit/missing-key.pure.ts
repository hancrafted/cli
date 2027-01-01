import type { EditedKey, EditedValue, Source, Splice } from './edit.types.ts';
import { insertedAfter, insertedIntoEmpty } from './flow-splices.pure.ts';
import { blockEntry, flowEntry } from './rendered.pure.ts';
import { insertion, lineEnd } from './source.pure.ts';
import { colonOf, flowPlaces, indentOf, isUnwritten, pairEnd } from './yaml-places.pure.ts';
import type { ConfigMap, ConfigPair } from './yaml-places.types.ts';

export function appendedToFile({ text, lineBreak }: Source, key: EditedKey, value: EditedValue): Splice {
  const gap = text === '' || text.endsWith('\n') ? '' : lineBreak;
  return insertion(text.length, `${gap}${blockEntry(key, value, { indent: '', lineBreak })}${lineBreak}`);
}

export function addedToMap(source: Source, map: ConfigMap, entry: { key: EditedKey; value: EditedValue }): Splice[] {
  const { key, value } = entry;
  const last = map.items.at(-1);
  if (map.flow) {
    const { bracket, entries } = flowPlaces(map);
    const lastEntry = entries.at(-1);
    return lastEntry === undefined
      ? [insertedIntoEmpty(source, bracket, ` ${flowEntry(key, value)} `)]
      : insertedAfter(source, lastEntry, [flowEntry(key, value)]);
  }
  if (last === undefined) return [];
  const { lineBreak } = source;
  const line = blockEntry(key, value, { indent: indentOf(source, map), lineBreak });
  return [insertion(lineEnd(source, pairEnd(last)), `${lineBreak}${line}`)];
}

export function addedToEmptyPair(
  source: Source,
  { map, pair }: { map: ConfigMap; pair: ConfigPair },
  { key, value }: { key: EditedKey; value: EditedValue },
): Splice {
  const colon = colonOf(pair);
  const held = `{ ${flowEntry(key, value)} }`;
  if (pair.value !== null && !isUnwritten(pair.value)) {
    return { from: pair.value.range[0], to: pair.value.range[1], text: held };
  }
  if (colon === undefined || map.flow) return valueInserted(pair, held);
  const { lineBreak } = source;
  const line = blockEntry(key, value, { indent: `${indentOf(source, map)}  `, lineBreak });
  return insertion(lineEnd(source, colon + 1), `${lineBreak}${line}`);
}

export function valueInserted(pair: ConfigPair, text: string): Splice {
  const colon = colonOf(pair);
  return colon === undefined ? insertion(pair.key.range[1], `: ${text}`) : insertion(colon + 1, ` ${text}`);
}
