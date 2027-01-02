import type { EditedValue } from '@hancrafted/kernel';
import { isCollection, isSeq, type ParsedNode, type YAMLSeq } from 'yaml';

import type { Source, Splice } from './edit.types.ts';
import { insertedAfter, insertedIntoEmpty } from './flow-splices.pure.ts';
import { valueInserted } from './missing-key.pure.ts';
import { renderedText, renderedValue } from './rendered.pure.ts';
import { insertion, lineEnd, textBeforeOnLine } from './source.pure.ts';
import { isUnwritten, lastFlowEntry, writtenEnd } from './yaml-places.pure.ts';
import type { ConfigPair } from './yaml-places.types.ts';

function addedItems(source: Source, list: YAMLSeq.Parsed<ParsedNode>, added: readonly string[]): Splice[] {
  const last = list.items.at(-1);
  const texts = added.map((text) => renderedText(text, last && source.text[last.range[0]]));
  if (list.flow) {
    const entry = lastFlowEntry(list);
    return entry === undefined
      ? [insertedIntoEmpty(source, list.range[0], texts.join(', '))]
      : insertedAfter(source, entry, texts);
  }
  if (last === undefined) return [];
  const lineStart = `${source.lineBreak}${' '.repeat(textBeforeOnLine(source, list.range[0]).length)}- `;
  return [insertion(lineEnd(source, writtenEnd(source, last)), texts.map((text) => `${lineStart}${text}`).join(''))];
}

export function valueSplices(source: Source, pair: ConfigPair, value: EditedValue): Splice[] {
  const { value: node } = pair;
  if (node === null || isUnwritten(node)) return [valueInserted(pair, renderedValue(value))];
  if (isSeq<ParsedNode>(node) && typeof value === 'object') {
    return addedItems(source, node, value.slice(node.items.length));
  }
  if (isCollection(node)) return [];
  const [from] = node.range;
  return [{ from, to: writtenEnd(source, node), text: renderedValue(value, source.text[from]) }];
}
