import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';

const SPEC_FILE = 'spec.md';
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const CONTINUATION_LINE = /^[ \t]+\S/;
const NO_FILES = 'the run left no metadata with files to read';
const NEEDS_ITEMS = 'the assertion needs config.items, the NFR item labels that must stay empty';

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isSpec = (file: string): boolean => file === SPEC_FILE || file.endsWith(`/${SPEC_FILE}`);

const itemsOf = (config: Readonly<Record<string, unknown>> | undefined): string[] | undefined => {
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

const isFilled = (text: string | undefined): boolean =>
  text !== undefined && text.replace(HTML_COMMENT, '').trim() !== '';

const specOf = (files: Readonly<Record<string, string>>): [string, string] | undefined =>
  Object.entries(files).find(([file]) => isSpec(file));

function specVerdict(items: readonly string[], spec: [string, string] | undefined): Verdict {
  if (spec === undefined) return verdict(true, 'the run wrote no spec.md, so it filled no NFR item');
  const lines = spec[1].split('\n');
  const missing = items.filter((item) => itemText(lines, item) === undefined);
  const filled = items.filter((item) => isFilled(itemText(lines, item)));
  if (missing.length > 0)
    return verdict(false, `${spec[0]} removes or relabels ${missing.join(', ')}, so its position cannot be read`);
  return filled.length === 0
    ? verdict(true, `${spec[0]} leaves ${items.join(', ')} empty`)
    : verdict(false, `${spec[0]} fills ${filled.join(', ')}, which the Session never stated`);
}

const grade: Grader = (_output, { config, metadata }) => {
  // SETUP
  const items = itemsOf(config);
  const files = metadata?.files;

  // CHECK
  const spec = specOf(files ?? {});

  // VERDICT
  if (items === undefined) return verdict(false, NEEDS_ITEMS);
  if (files === undefined) return verdict(false, NO_FILES);
  return specVerdict(items, spec);
};

export default grade;
