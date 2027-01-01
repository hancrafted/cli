import { type CST, isCollection, isMap, isScalar, isSeq, type ParsedNode, type YAMLSeq } from 'yaml';

import type { FlowEntry, Source } from './edit.types.ts';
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

const commasIn = ({ srcToken: token }: ConfigMap | YAMLSeq.Parsed): (number | undefined)[] =>
  token !== undefined && 'items' in token
    ? token.items.map(({ start }) => offsetOf(start, 'comma')).filter((comma) => comma !== undefined)
    : [];

export function lastFlowEntry(node: ConfigMap | YAMLSeq.Parsed): FlowEntry | undefined {
  const comma = commasIn(node)[node.items.length - 1];
  if (isMap<ParsedNode, ParsedNode | null>(node)) {
    const pair = node.items.at(-1);
    return pair && { start: pair.key.range[0], end: pairEnd(pair), comma };
  }
  const item = node.items.at(-1);
  return item && { start: item.range[0], end: contentEnd(item), comma };
}

export const indentOf = (source: Source, { items }: ConfigMap): string =>
  ' '.repeat(textBeforeOnLine(source, items[0].key.range[0]).length);
