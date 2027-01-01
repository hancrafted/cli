import { isAlias, isCollection, isMap, isScalar, type Node, type ParsedNode, visit, type YAMLMap } from 'yaml';

import type { Mistake, Parsed } from './config-document.types.ts';

const MERGE_KEY = '<<';
const PLAIN_TYPES = new Set(['string', 'number', 'boolean']);
const PLAIN_TAGS = new Set<string | undefined>([undefined, 'tag:yaml.org,2002:map', 'tag:yaml.org,2002:seq']);
const NO_PLAIN_VALUE =
  'a value is no plain map, list, text, number, true, false or null; remove its tag or write it as text in quotes';

const startOf = (node: Node): number => node.range?.[0] ?? 0;

function isPlain(node: Node): boolean {
  if (isScalar(node)) return node.value === null || PLAIN_TYPES.has(typeof node.value);
  return !isCollection(node) || PLAIN_TAGS.has(node.tag);
}

export function keyName(document: Parsed, key: ParsedNode): string | undefined {
  const node = isAlias(key) ? key.resolve(document) : key;
  if (!isScalar<string | number | boolean | symbol | null>(node)) return undefined;
  return typeof node.value === 'symbol' ? MERGE_KEY : String(node.value ?? '');
}

function problemOf(name: string | undefined, earlier: ReadonlySet<string | undefined>): string | undefined {
  if (name === undefined) return 'a key must be text';
  if (name === MERGE_KEY) return `${MERGE_KEY} is no key, and nothing is merged; write the keys out`;
  return earlier.has(name) ? `the key "${name}" is there twice; remove one of the two` : undefined;
}

function keyMistakes(document: Parsed, { items }: YAMLMap<ParsedNode>): Mistake[] {
  const earlier = new Set<string | undefined>();
  return items.flatMap(({ key }) => {
    const name = keyName(document, key);
    const wayOut = problemOf(name, earlier);
    earlier.add(name);
    return wayOut === undefined ? [] : [{ offset: startOf(key), wayOut }];
  });
}

export function unusableNodes(document: Parsed): Mistake[] {
  const mistakes: Mistake[] = [];
  visit(document, {
    Node: (_, node) => {
      if (!isPlain(node)) mistakes.push({ offset: startOf(node), wayOut: NO_PLAIN_VALUE });
      else if (isMap<ParsedNode>(node)) mistakes.push(...keyMistakes(document, node));
    },
  });
  return mistakes;
}
