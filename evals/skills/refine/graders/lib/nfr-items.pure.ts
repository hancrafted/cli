const SPEC_FILE = 'spec.md';
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const CONTINUATION_LINE = /^[ \t]+\S/;
const PLACEHOLDER = /^(?:tbd|todo|\.{3,})$/i;

export interface NfrItemsAudit {
  readonly path: string;
  readonly missing: readonly string[];
  readonly filled: readonly string[];
  readonly empty: readonly string[];
  readonly placeholders: readonly string[];
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isSpec = (file: string): boolean => file === SPEC_FILE || file.endsWith(`/${SPEC_FILE}`);

export const nfrItemsOf = (config: Readonly<Record<string, unknown>> | undefined): string[] | undefined => {
  const items = config?.items;
  return Array.isArray(items) && items.length > 0 && items.every((item) => typeof item === 'string')
    ? items
    : undefined;
};

const itemText = (lines: readonly string[], item: string): string | undefined => {
  const label = new RegExp(String.raw`^\s*-\s*\*\*${escapeRegExp(item)}:\*\*(.*)$`);
  const start = lines.findIndex((line) => label.test(line));
  if (start === -1) return undefined;
  const end = lines.findIndex((line, index) => index > start && !CONTINUATION_LINE.test(line));
  const rest = lines.slice(start + 1, end === -1 ? undefined : end);
  return [label.exec(lines[start] ?? '')?.[1] ?? '', ...rest].join('\n');
};

const cleaned = (text: string): string => text.replace(HTML_COMMENT, '').trim();

export function auditNfrItems(
  files: Readonly<Record<string, string>>,
  items: readonly string[],
): NfrItemsAudit | undefined {
  const spec = Object.entries(files).find(([file]) => isSpec(file));
  if (spec === undefined) return undefined;
  const lines = spec[1].split('\n');
  const entries = items.map((item) => ({ item, text: itemText(lines, item) }));
  return {
    path: spec[0],
    missing: entries.filter(({ text }) => text === undefined).map(({ item }) => item),
    filled: entries.filter(({ text }) => text !== undefined && cleaned(text) !== '').map(({ item }) => item),
    empty: entries.filter(({ text }) => text !== undefined && cleaned(text) === '').map(({ item }) => item),
    placeholders: entries
      .filter(({ text }) => text !== undefined && PLACEHOLDER.test(cleaned(text)))
      .map(({ item }) => item),
  };
}
