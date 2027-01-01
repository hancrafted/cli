import { isCollection, isSeq, type YAMLSeq } from 'yaml';

import { blockListSplices, itemDeletions } from './block-splices.pure.ts';
import type { EditedValue, Source, Splice } from './edit.types.ts';
import { flowListSplices } from './flow-splices.pure.ts';
import { listChanges } from './list-changes.pure.ts';
import { valueInserted } from './missing-key.pure.ts';
import { renderedValue } from './rendered.pure.ts';
import { blockItems, flowPlaces, isUnwritten, writtenEnd } from './yaml-places.pure.ts';
import type { ConfigPair } from './yaml-places.types.ts';

function listSplices(source: Source, pair: ConfigPair, value: readonly string[]): Splice[] {
  const list = pair.value as YAMLSeq.Parsed;
  const changes = listChanges(list.toJSON(), value);
  if (list.flow) {
    const places = flowPlaces(list);
    return changes.flatMap((change) => flowListSplices(source, places, change));
  }
  const items = blockItems(source, list);
  return value.length > 0
    ? changes.flatMap((change) => blockListSplices(source, items, change))
    : [valueInserted(pair, '[]'), ...itemDeletions(source, items)];
}

export function valueSplices(source: Source, pair: ConfigPair, value: EditedValue): Splice[] {
  const { value: node } = pair;
  if (node === null || isUnwritten(node)) return [valueInserted(pair, renderedValue(value))];
  if (isSeq(node) && typeof value !== 'string') return listSplices(source, pair, value);
  if (isCollection(node)) return [];
  const [from] = node.range;
  return [{ from, to: writtenEnd(source, node), text: renderedValue(value, source.text[from]) }];
}
