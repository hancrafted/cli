import { isMap, isScalar, parseDocument, type ParsedNode } from 'yaml';

import { type Edits, type EditsIn, itemsIn, type KeyPair, pairsIn, replaced, withEdits } from './text-edits.ts';

const NOTHING: EditsIn = () => [];
const OLD_SECTIONS = ['frontmatter', 'body-structure', 'indexes'];
const REPEATED_KEY = 'DUPLICATE_KEY';

const each =
  (edits: EditsIn): EditsIn =>
  (node) =>
    itemsIn(node).flatMap(edits);

const eachValue =
  (edits: EditsIn): EditsIn =>
  (node) =>
    pairsIn(node).flatMap(({ value }) => edits(value));

interface KeyChange {
  readonly name?: string;
  readonly below?: EditsIn;
  readonly whole?: (pair: KeyPair) => Edits;
}

const keys =
  (changes: Readonly<Record<string, KeyChange>>): EditsIn =>
  (node) =>
    pairsIn(node).flatMap((pair) => {
      const { name, below = NOTHING, whole } = Object.hasOwn(changes, pair.name) ? changes[pair.name] : {};
      if (whole !== undefined) return whole(pair);
      return [...(name === undefined ? [] : [replaced(pair.key, name)]), ...below(pair.value)];
    });

function instruction({ key, value }: KeyPair): Edits {
  const [start] = key.range;
  const [stale, ...others] = pairsIn(value);
  if (!isMap(value) || others.length > 0) throw new Error(`no translation for assess at offset ${start}`);
  if (stale === undefined) return [{ start, end: value.range[1], text: "staleInstruction: ''" }];
  const opening = { start, end: stale.key.range[1], text: 'staleInstruction' };
  const end = stale.value?.range[1] ?? stale.key.range[1];
  return value.flow ? [opening, { start: end, end: value.range[1], text: '' }] : [opening];
}

const HEADING_WORDS: Readonly<Record<string, string>> = {
  allow: 'allowed',
  forbid: 'forbidden',
  allowed: 'allow',
  forbidden: 'forbid',
};

const headingWord: EditsIn = (node) =>
  isScalar(node) && typeof node.value === 'string' && Object.hasOwn(HEADING_WORDS, node.value)
    ? [replaced(node as ParsedNode, HEADING_WORDS[node.value])]
    : [];

const heading: EditsIn = (node) =>
  keys({ allowed: { below: each(keys({ title: { name: 'value' } })) }, headings: { below: each(heading) } })(node);

const frontmatterRule = keys({
  excludeFiles: { name: 'exclude' },
  unknownKeys: { name: 'unknownFields' },
  assess: { whole: instruction },
  fields: { below: eachValue(keys({ itemMaxLength: { name: 'maxItemLength' } })) },
});

const bodyRule = keys({
  excludeFiles: { name: 'exclude' },
  types: { name: 'documentTypes' },
  undefinedHeadings: { name: 'unknownHeadings', below: headingWord },
  headings: { below: each(heading) },
});

const sections = keys({
  frontmatter: { below: keys({ assess: { whole: instruction }, rules: { below: each(frontmatterRule) } }) },
  'body-structure': { name: 'bodyStructure', below: keys({ rules: { below: each(bodyRule) } }) },
  indexes: { below: keys({ directories: { name: 'folders' }, descriptionSource: { name: 'descriptionFile' } }) },
});

const parsed = (text: string) => parseDocument<ParsedNode>(text, { keepSourceTokens: true });

const indented = (text: string): string => text.replaceAll(/^(?=.*\S)/gm, '  ');

export function isOldMarkdownConfig(text: string): boolean {
  const names = pairsIn(parsed(text).contents).map(({ name }) => name);
  return names.length > 0 && names.every((name) => OLD_SECTIONS.includes(name));
}

export function newMarkdownConfig(text: string): string {
  const { contents, errors } = parsed(text);
  if (!isMap(contents) || errors.some(({ code }) => code !== REPEATED_KEY)) return text;
  const start = text.lastIndexOf('\n', contents.range[0]) + 1;
  const written = withEdits(text, sections(contents));
  return `${written.slice(0, start)}markdown:\n${indented(written.slice(start))}`;
}
