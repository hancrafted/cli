import type { Entry, GeneratedConfig, ListStyle, Place, Quote, Section } from './generated-configs.types.ts';

type Random = (below: number) => number;

const QUOTES: readonly Quote[] = ['none', 'single', 'double'];
const LIST_STYLES: readonly ListStyle[] = [
  'inline',
  'inline with a last comma',
  'lines',
  'lines with a last comma',
  'block',
  'flush block',
];
const PLAIN_TEXTS = ['hmod', 'evl', 'hdoc', 'docs/', 'a-b', 'night.v2'];
const QUOTED_TEXTS = [...PLAIN_TEXTS, '', '12', 'true', 'docs/**/*.md', 'a: b', 'x # y', '- z', 'über', '[', '\\n'];
const SECTIONS = ['adr', 'slots', 'project', 'verify'];
const ENTRIES = ['packs', 'profile', 'files', 'enabled'];

export function randomFrom(seed: number): Random {
  let state = seed + 1;
  return (below) => {
    state = (Math.imul(state, 48271) ^ (state >>> 15)) >>> 0;
    return state % below;
  };
}

export const oneOf = <Value>(random: Random, values: readonly Value[]): Value => values[random(values.length)];

export const textsFor = (quote: Quote): readonly string[] => (quote === 'none' ? PLAIN_TEXTS : QUOTED_TEXTS);

function commentMaker(random: Random): () => string {
  let count = 0;
  return () => {
    if (random(3) > 0) return '';
    count += 1;
    return `# note ${count}: packs: [x], 'y`;
  };
}

function entryOf(random: Random, name: string, comment: () => string): Entry {
  const quote = oneOf(random, QUOTES);
  const text = () => oneOf(random, textsFor(quote));
  const items = Array.from({ length: 1 + random(4) }, () => ({ text: text(), comment: comment() }));
  const value = random(3) === 0 ? text() : { style: oneOf(random, LIST_STYLES), items };
  return { name, above: comment(), comment: comment(), quote, value };
}

export function generatedConfig(random: Random): GeneratedConfig {
  const comment = commentMaker(random);
  const sections = SECTIONS.slice(0, 1 + random(SECTIONS.length)).map((name) => ({
    name,
    above: comment(),
    style: random(3) === 0 ? ('flow' as const) : ('block' as const),
    entries: ENTRIES.slice(random(3), 3 + random(2)).map((entry) => entryOf(random, entry, comment)),
  }));
  const isOneLine = sections.flatMap(sectionLines).length === 1;
  return { sections, lineBreak: oneOf(random, ['\n', '\r\n']), endsWithLineBreak: isOneLine || random(4) > 0 };
}

function written(text: string, quote: Quote): string {
  if (quote === 'none') return text;
  return quote === 'single' ? `'${text}'` : JSON.stringify(text);
}

const behind = (text: string, comment: string): string => (comment === '' ? text : `${text} ${comment}`);

function listLines({ name, comment, quote, value }: Entry): string[] {
  if (typeof value === 'string') return [behind(`  ${name}: ${written(value, quote)}`, comment)];
  const { style, items } = value;
  const texts = items.map(({ text }) => written(text, quote));
  const lastComma = style.endsWith('comma') ? ',' : '';
  if (style.startsWith('inline')) return [behind(`  ${name}: [${texts.join(', ')}${lastComma}]`, comment)];
  const isBlock = style.endsWith('block');
  const indent = style === 'flush block' ? '  ' : '    ';
  const lines = items.map((item, index) => {
    const comma = index < items.length - 1 ? ',' : lastComma;
    return behind(`${indent}${isBlock ? '- ' : ''}${texts[index]}${isBlock ? '' : comma}`, item.comment);
  });
  return isBlock ? [behind(`  ${name}:`, comment), ...lines] : [behind(`  ${name}: [`, comment), ...lines, '  ]'];
}

function inlineEntry({ name, quote, value }: Entry): string {
  if (typeof value === 'string') return `${name}: ${written(value, quote)}`;
  return `${name}: [${value.items.map(({ text }) => written(text, quote)).join(', ')}]`;
}

const ownLine = (comment: string, indent: string): string[] => (comment === '' ? [] : [`${indent}${comment}`]);

function sectionLines({ name, above, style, entries }: Section): string[] {
  if (style === 'flow') return [...ownLine(above, ''), `${name}: { ${entries.map(inlineEntry).join(', ')} }`];
  const lines = entries.flatMap((entry) => [...ownLine(entry.above, '  '), ...listLines(entry)]);
  return [...ownLine(above, ''), `${name}:`, ...lines];
}

export function configText({ sections, lineBreak, endsWithLineBreak }: GeneratedConfig): string {
  return sections.flatMap(sectionLines).join(lineBreak) + (endsWithLineBreak ? lineBreak : '');
}

const valueOf = ({ value }: Entry): unknown =>
  typeof value === 'string' ? value : value.items.map(({ text }) => text);

export const configValues = ({ sections }: GeneratedConfig): Record<string, Record<string, unknown>> =>
  Object.fromEntries(
    sections.map(({ name, entries }) => [
      name,
      Object.fromEntries(entries.map((entry) => [entry.name, valueOf(entry)])),
    ]),
  );

export function linesOutside(config: GeneratedConfig, place: Place): string[] {
  return config.sections.flatMap((section) => {
    if (section.name !== place.section) return sectionLines(section);
    if (section.style === 'flow') return ownLine(section.above, '');
    return sectionLines({ ...section, entries: section.entries.filter(({ name }) => name !== place.entry) });
  });
}

export const withEntry = (config: GeneratedConfig, place: Place, change: (entry: Entry) => Entry): GeneratedConfig => ({
  ...config,
  sections: config.sections.map((section) =>
    section.name === place.section
      ? { ...section, entries: section.entries.map((entry) => (entry.name === place.entry ? change(entry) : entry)) }
      : section,
  ),
});

export const withNewEntry = (config: GeneratedConfig, { section, entry }: Place, text: string): GeneratedConfig => {
  const added: Entry = { name: entry, above: '', comment: '', quote: 'none', value: text };
  const isThere = config.sections.some(({ name }) => name === section);
  const sections = isThere
    ? config.sections.map((held) => (held.name === section ? { ...held, entries: [...held.entries, added] } : held))
    : [...config.sections, { name: section, above: '', style: 'block' as const, entries: [added] }];
  return { ...config, sections };
};
