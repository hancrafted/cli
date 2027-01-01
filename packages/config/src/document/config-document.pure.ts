import { isAlias, isMap, isSeq, LineCounter, parseDocument, type ParsedNode, visit } from 'yaml';

import type { ConfigKey } from '../section/section.types.ts';
import type { BrokenDocument, ConfigDocument, LocatedFault } from './config-document.types.ts';
import { isRecord } from './record.pure.ts';

type Parsed = ReturnType<typeof parseDocument<ParsedNode>>;
type Values = { readonly values: unknown } | { readonly problem: string };

const notYaml = (line: number, wayOut: string): LocatedFault => ({
  line,
  fault: { code: 'CONFIG_NOT_YAML', key: [], wayOut },
});

const firstOfEachLine = (faults: readonly LocatedFault[]): LocatedFault[] =>
  faults.filter(({ line }, index) => faults.findIndex((other) => other.line === line) === index);

function valuesOf(document: Parsed): Values {
  try {
    const values: unknown = document.toJS();
    JSON.stringify(values);
    return { values };
  } catch (error) {
    if (error instanceof ReferenceError) return { problem: error.message };
    return { problem: 'An anchor must not contain itself' };
  }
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

function childAt(document: Parsed, parent: ParsedNode | null, part: string | number) {
  const node = isAlias(parent) ? (parent.resolve(document) as ParsedNode | undefined) : parent;
  if (isMap<ParsedNode, ParsedNode | null>(node)) {
    const pair = node.items.find(({ key }) => String(key) === String(part));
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
  });
  const lastContent = text.trimEnd().length;
  const lineAt = (offset: number): number => Math.max(lines.linePos(Math.min(offset, lastContent)).line, 1);
  const broken = [...document.errors, ...document.warnings]
    .map(({ pos, message }) => notYaml(lineAt(pos[0]), `${message}; repair the YAML`))
    .toSorted((one, other) => one.line - other.line);
  if (broken.length > 0) return { kind: 'broken', faults: firstOfEachLine(broken) };
  const read = valuesOf(document);
  if ('problem' in read) {
    const line = lineAt(suspiciousAliasOffset(document));
    return { kind: 'broken', faults: [notYaml(line, `${read.problem}; repair the YAML`)] };
  }
  const values = read.values ?? {};
  if (!isRecord(values)) {
    return { kind: 'broken', faults: [notYaml(lineAt(offsetOf(document, [])), 'must be a map of keys')] };
  }
  return { kind: 'parsed', values, root: document.contents, lineOf: (key) => lineAt(offsetOf(document, key)) };
}
