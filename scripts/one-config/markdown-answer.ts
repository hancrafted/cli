import { isMap, isScalar, isSeq, parseDocument, type ParsedNode } from 'yaml';

import { type Edits, type EditsIn, itemsIn, type KeyPair, pairsIn, replaced, withEdits } from './text-edits.ts';

export const OLD_FILE = 'markdown-harness.config.yaml';
export const NEW_FILE = 'hancrafted.config.yaml';

const KEYS: Readonly<Record<string, string>> = {
  unknownKeys: 'unknownFields',
  itemMaxLength: 'maxItemLength',
  undefinedHeadings: 'unknownHeadings',
};
const HEADING_WORDS: Readonly<Record<string, string>> = { allow: 'allowed', forbid: 'forbidden' };
const LOCATION_CHANGES: readonly (readonly [RegExp, string])[] = [
  [/^body-structure\b/, 'bodyStructure'],
  [/(rules\[\d+\])\.excludeFiles\b/, '$1.exclude'],
  [/\.unknownKeys\b/, '.unknownFields'],
  [/\.itemMaxLength\b/, '.maxItemLength'],
  [/\.types\b/, '.documentTypes'],
  [/\.undefinedHeadings\b/, '.unknownHeadings'],
  [/(\.allowed\[\d+\])\.title\b/, '$1.value'],
  [/^indexes\.directories\b/, 'indexes.folders'],
  [/^indexes\.descriptionSource\b/, 'indexes.descriptionFile'],
  [/\.assess(\.stale)?\b/, '.staleInstruction'],
];

const textOf = (node: ParsedNode | null): string =>
  isScalar(node) && typeof node.value === 'string' ? node.value : '';

function newLocation(code: string, location: string): string {
  if (location.startsWith('markdown.')) return location;
  if (location.endsWith('.yaml')) return code === 'CONFIG_NO_MODULE_SECTION' ? 'markdown' : location;
  return `markdown.${LOCATION_CHANGES.reduce((below, [old, now]) => below.replace(old, now), location)}`;
}

function faultEdits(pairs: readonly KeyPair[]): Edits {
  const valueOf = (key: string) => pairs.find(({ name }) => name === key)?.value ?? null;
  const [code, location] = [textOf(valueOf('code')), valueOf('location')];
  if (!code.startsWith('CONFIG_') || location === null) return [];
  return [replaced(location, newLocation(code, textOf(location)))];
}

const titleEdits = (allowed: ParsedNode | null): Edits =>
  itemsIn(allowed).flatMap((item) =>
    pairsIn(item)
      .filter(({ name }) => name === 'title')
      .map(({ key }) => replaced(key, 'value')),
  );

const wordEdits = (value: ParsedNode | null): Edits =>
  value !== null && Object.hasOwn(HEADING_WORDS, textOf(value)) ? [replaced(value, HEADING_WORDS[textOf(value)])] : [];

function pairEdits({ name, key, value }: KeyPair): Edits {
  if (name === 'types' && isSeq(value)) return [replaced(key, 'documentTypes')];
  if (name === 'allowed') return titleEdits(value);
  const renamed = Object.hasOwn(KEYS, name) ? [replaced(key, KEYS[name])] : [];
  return name === 'undefinedHeadings' ? [...renamed, ...wordEdits(value)] : renamed;
}

const editsIn: EditsIn = (node) => {
  if (isSeq(node)) return itemsIn(node).flatMap(editsIn);
  if (!isMap(node)) return [];
  const pairs = pairsIn(node);
  return [...faultEdits(pairs), ...pairs.flatMap((pair) => [...pairEdits(pair), ...editsIn(pair.value)])];
};

export const withNewNames = (text: string): string =>
  text.replaceAll(OLD_FILE, NEW_FILE).replaceAll('indexes.directories', 'markdown.indexes.folders');

function newAnswer(text: string): string {
  const document = parseDocument<ParsedNode>(text);
  return document.errors.length > 0 ? text : withEdits(text, editsIn(document.contents));
}

const ONE_ANSWER = /^[[{](?:.*[\]}]$|\n[^]*?\n[\]}]$)/gm;

export const newMarkdownAnswer = (text: string): string => withNewNames(text.replaceAll(ONE_ANSWER, newAnswer));
