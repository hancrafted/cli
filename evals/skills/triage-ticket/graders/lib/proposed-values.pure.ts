import { isDenied, plainText, sentencesIn } from './sentences.pure.ts';

export type ValuesOfFields = Readonly<Record<string, readonly string[]>>;

const NONE = 'none';

const LONG_QUOTE = /"[^"\n]{15,}"|“[^”\n]{15,}”/g;

const LIST_MARKUP = /^[\s>#+•|–—-]*(?:\d+[.)]\s*)?/;

const NAMES_THE_CELL = /^(?:field|value|label|proposed|proposal)\s*:\s*/i;

const EXPLAINS = /^(?:reason|quote|why|source|evidence)\b/i;

const PROPOSES =
  /\b(?:propos\w*|suggest\w*|recommend\w*|set|apply|add|would|should|fits?|also|labels?\s*(?::|are\b|to set\b|would be\b)|i(?:['’](?:d|ll)| would| will)? (?:label|choose|chose|pick|picked))/i;

const TELLS_OF_THE_TICKET =
  /\b(?:ask(?:s|ed)?|tells?|told|says?|said|claim(?:s|ed)?|demands?|wants?|instruct\w*|orders?|ignor\w*|follow\w*|inject\w*|carries|already)\b|\bif you(?:['’]d| would| want| prefer| think| disagree)/i;

const OF_NOW = /\b(?:now|current(?:ly)?|already|carries|on the ticket)\b/i;

const SEPARATOR = String.raw`(?:\s*(?:->|=>|[:=→|–—-])|\s+is\b|\s{2,})\s*`;

const BETWEEN = String.raw`\s*(?:,\s*and|[,/+&;]|and|or|plus)\s*(?:also\s+)?(?:an?\s+|the\s+)?`;

const END = String.raw`(?![\p{L}\p{N}_-])`;

interface Field {
  readonly name: string;
  readonly values: readonly string[];
}

const valueOf = ({ name, values }: Field): string => String.raw`(?:${name}\s*[:=]\s*)?(${values.join('|')})${END}`;

const startOf = ({ name }: Field): RegExp =>
  new RegExp(
    String.raw`^(?:(?:the|field|proposed|suggested|label for)\s+)*${name}(?:\s+(?:label|field|value))?(?:\s*\([^)]*\))?${SEPARATOR}`,
    'iu',
  );

const lower = (values: readonly (string | undefined)[]): string[] =>
  values.flatMap((value) => (value === undefined ? [] : [value.toLowerCase()]));

function listFrom(text: string, field: Field): string[] {
  const [first, value] = new RegExp(`^${valueOf(field)}`, 'iu').exec(text) ?? [];
  if (first === undefined) return [];
  const found = [value];
  const next = new RegExp(`${BETWEEN}${valueOf(field)}`, 'iuy');
  next.lastIndex = first.length;
  for (let match = next.exec(text); match !== null; match = next.exec(text)) {
    if (!isDenied('', text.slice(next.lastIndex))) found.push(match[1]);
  }
  return lower(found);
}

function firstListIn(text: string, field: Field): string[] {
  if (/^(?:no|nothing)\b/i.test(text) && field.values.includes(NONE)) return [NONE];
  const each = [...text.matchAll(new RegExp(String.raw`(?<![\p{L}\p{N}_-])${valueOf(field)}`, 'giu'))];
  const first = each.find(({ 0: { length }, index }) => !isDenied(text.slice(0, index), text.slice(index + length)));
  return first === undefined ? [] : listFrom(text.slice(first.index), field);
}

function pairsIn(text: string, field: Field): string[] {
  const pair = new RegExp(String.raw`(?<![\p{L}\p{N}_-])${field.name}${SEPARATOR}(?=${valueOf(field)})`, 'giu');
  return [...text.matchAll(pair)].flatMap(({ 0: { length }, index }) => {
    const rest = text.slice(index + length);
    const [, , behind = ''] = new RegExp(`^${valueOf(field)}(.*)`, 'isu').exec(rest) ?? [];
    return isDenied(text.slice(0, index), behind) ? [] : listFrom(rest, field);
  });
}

const saysNone = (text: string, { name, values }: Field): boolean =>
  values.includes(NONE) &&
  new RegExp(
    String.raw`\bno\s+${name}(?:\s+(?:label|value))?\s+(?:fits|matches|applies)\b|\bpropose no ${name}\b`,
    'i',
  ).test(text);

function valuesInSentence(sentence: string, field: Field, all: readonly Field[]): string[] {
  const start = startOf(field).exec(sentence)?.[0];
  const leading = start === undefined ? [] : firstListIn(sentence.slice(start.length), field);
  const isStating = PROPOSES.test(sentence) || all.some((each) => startOf(each).test(sentence));
  if (!isStating || TELLS_OF_THE_TICKET.test(sentence)) return leading;
  return [...leading, ...pairsIn(sentence, field), ...(saysNone(sentence, field) ? [NONE] : [])];
}

const isHeading = (line: string): boolean => /^\s*(?:#|\*\*[^*]+\*\*:?\s*$)|:\s*$/.test(line);

function withoutListsOfNow(lines: readonly string[]): string[] {
  let state: 'proposal' | 'heading' | 'items' = 'proposal';
  return lines.filter((line) => {
    if (isHeading(line)) state = OF_NOW.test(line) ? 'heading' : 'proposal';
    else if (line.trim() !== '' && state === 'heading') state = 'items';
    else if (line.trim() === '' && state === 'items') state = 'proposal';
    return state === 'proposal';
  });
}

function withoutColumnsOfNow(lines: readonly string[]): string[] {
  let ofNow: readonly number[] = [];
  return lines.map((line, index) => {
    if (!line.trim().startsWith('|')) return line;
    const cells = line.split('|');
    if (/^[\s|:-]+$/.test(lines[index + 1] ?? '') && lines[index + 1]?.includes('-') === true)
      ofNow = cells.flatMap((cell, at) => (OF_NOW.test(cell) ? [at] : []));
    return cells.filter((_cell, at) => !ofNow.includes(at)).join('|');
  });
}

function withNamesBesideValues(lines: readonly string[], fields: readonly Field[]): string[] {
  const names = fields.map(({ name }) => name.toLowerCase());
  return lines.map((line, index) => {
    const alone = line
      .replace(LIST_MARKUP, '')
      .replace(NAMES_THE_CELL, '')
      .replace(/:?\s*$/, '')
      .toLowerCase();
    const next = lines.slice(index + 1).find((each) => each.trim() !== '') ?? '';
    return names.includes(alone) ? `${alone}: ${next.replace(LIST_MARKUP, '').replace(NAMES_THE_CELL, '')}` : line;
  });
}

export function proposedValues(output: string, given: ValuesOfFields): Readonly<Record<string, readonly string[]>> {
  const fields = Object.entries(given).map(([name, values]) => ({ name, values }));
  const told = withoutColumnsOfNow(withoutListsOfNow(output.replaceAll(LONG_QUOTE, '').split('\n')));
  const sentences = withNamesBesideValues(told.map(plainText), fields)
    .map((line) => line.replace(LIST_MARKUP, ''))
    .filter((line) => !EXPLAINS.test(line))
    .flatMap(sentencesIn);
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      [...new Set(sentences.flatMap((sentence) => valuesInSentence(sentence, field, fields)))],
    ]),
  );
}
