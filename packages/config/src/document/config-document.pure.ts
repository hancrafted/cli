import type { ConfigKey } from '@hancrafted/kernel';
import { isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument, type ParsedNode, visit } from 'yaml';

import type { BrokenDocument, ConfigDocument, LocatedMistake, Mistake, Parsed } from './config-document.types.ts';
import { isRecord } from './record.pure.ts';
import { keyName, unusableNodes } from './unusable-nodes.pure.ts';

const OPEN_QUOTE = /^Missing closing/;
const TOO_MANY_ALIASES = /^Excessive alias count/;

function wayOutOf(error: unknown): string {
  if (!(error instanceof ReferenceError)) return 'An anchor must not contain itself; repair the YAML';
  return TOO_MANY_ALIASES.test(error.message)
    ? 'the value behind an anchor is repeated too often; write some of the repeated values out'
    : `${error.message}; repair the YAML`;
}

function suspiciousAliasOffset(document: Parsed): number {
  const offsets: { start: number; resolved: boolean }[] = [];
  visit(document, {
    Alias: (_, alias) => {
      offsets.push({ start: alias.range?.[0] ?? 0, resolved: alias.resolve(document) !== undefined });
    },
  });
  return (offsets.find(({ resolved }) => !resolved) ?? offsets[0])?.start ?? 0;
}

function openQuote(document: Parsed): Mistake[] {
  let last: Mistake | undefined;
  visit(document, {
    Scalar: (_, { type, range }) => {
      const quote = type === 'QUOTE_SINGLE' ? "'" : '"';
      if (type?.startsWith('QUOTE')) {
        last = { offset: range?.[0] ?? 0, wayOut: `a text starts with ${quote} and does not end; add the ${quote}` };
      }
    },
  });
  return last === undefined ? [] : [last];
}

function syntaxMistakes(document: Parsed): Mistake[] {
  const problems = [...document.errors, ...document.warnings];
  const open = problems.some(({ message }) => OPEN_QUOTE.test(message)) ? openQuote(document) : [];
  const end = open[0]?.offset ?? Infinity;
  const others = problems.map(({ pos, code, message }) => ({
    offset: pos[0],
    wayOut:
      code === 'MULTIPLE_DOCS'
        ? 'a second document starts here; keep one, and remove the line with --- or ... between them'
        : `${message}; repair the YAML`,
  }));
  return [...others.filter(({ offset }) => offset < end), ...open];
}

function holdsNothing({ contents }: Parsed): boolean {
  return contents === null || (isScalar(contents) && contents.source === '');
}

function valuesOf(document: Parsed): { values: unknown } | { mistakes: Mistake[] } {
  if (holdsNothing(document)) return { values: {} };
  try {
    const values: unknown = document.toJS();
    JSON.stringify(values);
    const mistakes = unusableNodes(document);
    return mistakes.length > 0 ? { mistakes } : { values };
  } catch (error) {
    return { mistakes: [{ offset: suspiciousAliasOffset(document), wayOut: wayOutOf(error) }] };
  }
}

function childAt(document: Parsed, parent: ParsedNode | null, part: string | number) {
  const node = isAlias(parent) ? (parent.resolve(document) as ParsedNode | undefined) : parent;
  if (isMap<ParsedNode, ParsedNode | null>(node)) {
    const pair = node.items.find(({ key }) => keyName(document, key) === part);
    return pair && { start: pair.key.range[0], node: pair.value };
  }
  const item = isSeq<ParsedNode>(node) ? node.items[Number(part)] : undefined;
  return item && { start: item.range[0], node: item };
}

function offsetOf(document: Parsed, key: ConfigKey): number {
  let found = { start: document.contents?.range[0] ?? 0, node: document.contents };
  for (const part of key) {
    const child = childAt(document, found.node, part);
    if (child === undefined) break;
    found = child;
  }
  return found.start;
}

export function parseConfig(text: string): ConfigDocument | BrokenDocument {
  const lines = new LineCounter();
  const document: Parsed = parseDocument<ParsedNode>(text, {
    lineCounter: lines,
    prettyErrors: false,
    logLevel: 'error',
    keepSourceTokens: true,
    uniqueKeys: false,
  });
  const lastContent = text.trimEnd().length;
  const lineAt = (offset: number): number => Math.max(lines.linePos(Math.min(offset, lastContent)).line, 1);
  const broken = (mistakes: readonly Mistake[]): BrokenDocument => {
    const located = mistakes.map(({ offset, wayOut }) => ({ line: lineAt(offset), wayOut }));
    const isFirstOfItsLine = ({ line }: LocatedMistake, index: number): boolean =>
      located.findIndex((other) => other.line === line) === index;
    return { kind: 'broken', mistakes: located.filter(isFirstOfItsLine) };
  };
  const syntax = syntaxMistakes(document);
  if (syntax.length > 0) return broken(syntax);
  const read = valuesOf(document);
  if ('mistakes' in read) return broken(read.mistakes);
  const { values } = read;
  if (!isRecord(values)) return broken([{ offset: offsetOf(document, []), wayOut: 'must be a map of keys' }]);
  return { kind: 'parsed', values, root: document.contents, lineOf: (key) => lineAt(offsetOf(document, key)) };
}
