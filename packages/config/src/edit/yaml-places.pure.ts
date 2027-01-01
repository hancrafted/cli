import { type CST, isCollection, isMap, isScalar, isSeq, type ParsedNode, type YAMLSeq } from 'yaml';

import type { BlockItem, FlowEntry, Source } from './edit.types.ts';
import { beforeLineBreak, textBeforeOnLine } from './source.pure.ts';
import type { ConfigMap, ConfigPair } from './yaml-places.types.ts';

function offsetOf(tokens: readonly CST.SourceToken[] | undefined, type: CST.TokenType): number | undefined {
  return tokens?.find((token) => token.type === type)?.offset;
}

export const isUnwritten = (node: ParsedNode | null): boolean =>
  node === null || (isScalar(node) && node.range[0] === node.range[1]);

export const isNothing = (node: ParsedNode | null): boolean => node === null || (isScalar(node) && node.value === null);

export const pairNamed = (map: ConfigMap, name: string): ConfigPair | undefined =>
  map.items.find(({ key }) => isScalar(key) && String(key.value) === name);

export const colonOf = ({ srcToken }: ConfigPair): number | undefined => offsetOf(srcToken?.sep, 'map-value-ind');

export function pairEnd(pair: ConfigPair): number {
  const { key, value } = pair;
  const colon = colonOf(pair);
  return value === null || isUnwritten(value) ? (colon ?? key.range[1] - 1) + 1 : contentEnd(value);
}

function contentEnd(node: ParsedNode): number {
  if (isCollection(node) && !node.flow) {
    const last = isMap<ParsedNode, ParsedNode | null>(node) ? node.items.at(-1) : undefined;
    const lastItem = isSeq<ParsedNode>(node) ? node.items.at(-1) : undefined;
    if (last !== undefined) return pairEnd(last);
    if (lastItem !== undefined) return contentEnd(lastItem);
  }
  return node.range[1];
}

export const writtenEnd = (source: Source, node: ParsedNode): number =>
  Math.max(beforeLineBreak(source, contentEnd(node)), node.range[0]);

const itemTokens = (node: ConfigMap | YAMLSeq.Parsed): readonly CST.CollectionItem[] => {
  const token = node.srcToken;
  return token !== undefined && 'items' in token ? token.items : [];
};

export function flowPlaces(node: ConfigMap | YAMLSeq.Parsed) {
  const commas = itemTokens(node)
    .map(({ start }) => offsetOf(start, 'comma'))
    .filter((comma) => comma !== undefined);
  const entries = isMap(node)
    ? node.items.map((pair) => ({ start: pair.key.range[0], end: pairEnd(pair) }))
    : node.items.map((item) => ({ start: item.range[0], end: contentEnd(item) }));
  return {
    bracket: node.range[0],
    entries: entries.map((entry, index): FlowEntry => ({ ...entry, comma: commas[index] })),
  };
}

export function blockItems(source: Source, list: YAMLSeq.Parsed): BlockItem[] {
  const tokens = itemTokens(list);
  return list.items.map((item, index) => {
    const dash = offsetOf(tokens[index]?.start, 'seq-item-ind') ?? item.range[0];
    const start = isUnwritten(item) ? dash + 1 : item.range[0];
    const end = isUnwritten(item) ? dash + 1 : writtenEnd(source, item);
    return { dash, indent: textBeforeOnLine(source, dash).length, start, end };
  });
}

export const indentOf = (source: Source, { items }: ConfigMap): string =>
  ' '.repeat(textBeforeOnLine(source, items[0].key.range[0]).length);
