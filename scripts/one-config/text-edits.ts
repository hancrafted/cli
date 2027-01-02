import { isMap, isScalar, isSeq, type ParsedNode } from 'yaml';

export interface Edit {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export type Edits = readonly Edit[];

export type EditsIn = (node: ParsedNode | null) => Edits;

export interface KeyPair {
  readonly name: string;
  readonly key: ParsedNode;
  readonly value: ParsedNode | null;
}

export function pairsIn(node: ParsedNode | null): readonly KeyPair[] {
  if (!isMap<ParsedNode, ParsedNode | null>(node)) return [];
  return node.items.map(({ key, value }) => ({ name: isScalar(key) ? String(key.value) : '', key, value }));
}

export const itemsIn = (node: ParsedNode | null): readonly ParsedNode[] => (isSeq<ParsedNode>(node) ? node.items : []);

const isQuoted = (text: string, start: number): boolean => text[start] === '"';

export const replaced = ({ range: [start, end] }: ParsedNode, text: string): Edit => ({ start, end, text });

export function withEdits(text: string, edits: Edits): string {
  return edits
    .toSorted((one, other) => other.start - one.start)
    .reduce((below, { start, end, text: written }) => {
      const quoted = isQuoted(text, start) ? `"${written}"` : written;
      return `${below.slice(0, start)}${quoted}${below.slice(end)}`;
    }, text);
}
