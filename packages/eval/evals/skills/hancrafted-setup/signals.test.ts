import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.join(import.meta.dirname, '../../../../..');
const REFERENCES = path.join(REPO_ROOT, 'packages/eval/skills/hancrafted-setup/references');
const SOURCE_FOLDERS = ['packages/init/src', 'packages/verify/src', 'packages/cli/src'];
const SIGNAL_HEADER = /^\| Signal \|/;
const TABLE_ROW = /^\|/;
const SEPARATOR_ROW = /^\| -/;
const CELL_SEPARATOR = /(?<!\\)\|/;
const NO_LINE = 'No line:';
const SPAN = /`([^`]+)`/g;
const SIGNAL_HOLE = /(<[^>]+>|\.\.\.)/;
const VALUE = 0;
const REST = 1;
const SPACE = /\s/;
const COMMENT_END: Readonly<Record<string, string>> = { '//': '\n', '/*': '*/' };
const QUOTES = new Set(["'", '"']);
const ESCAPED: Readonly<Record<string, string>> = { n: '\n', t: '\t' };
const MIN_LETTERS = 3;
const LETTER = /[a-z0-9]/i;

type Hole = typeof VALUE | typeof REST;
type Glob = readonly (string | Hole)[];

const isHole = (token: string | Hole | undefined): token is Hole => typeof token === 'number';

const unescaped = (char: string | undefined): string => ESCAPED[char ?? ''] ?? char ?? '';

const globOf = (parts: readonly (string | Hole)[]): Glob =>
  parts
    .flatMap<string | Hole>((part) => (isHole(part) ? [part] : part.split('')))
    .filter((token, at, all) => !isHole(token) || !isHole(all[at - 1]));

const trimmed = (glob: Glob): Glob => {
  const first = glob.findIndex((token) => isHole(token) || token.trim() !== '');
  const last = glob.findLastIndex((token) => isHole(token) || token.trim() !== '');
  return glob.slice(first, last + 1);
};

const linesOf = (glob: Glob): Glob[] => {
  const breaks = [-1, ...glob.flatMap((char, at) => (char === '\n' ? [at] : [])), glob.length];
  return breaks.slice(1).map((end, at) => trimmed(glob.slice((breaks[at] ?? 0) + 1, end)));
};

const openEnded = (glob: Glob): Glob => (isHole(glob.at(-1)) ? [...glob.slice(0, -1), REST] : glob);

interface Scan {
  readonly source: string;
  readonly found: (string | Hole)[][];
}

function skipComment({ source }: Scan, at: number): number | undefined {
  const end = COMMENT_END[source.slice(at, at + 2)];
  if (end === undefined) return undefined;
  const found = source.indexOf(end, at + 2);
  return found === -1 ? source.length : found + end.length;
}

function readQuoted(scan: Scan, at: number): number {
  const { source } = scan;
  let text = '';
  let next = at + 1;
  while (next < source.length && source[next] !== source[at] && source[next] !== '\n') {
    const escaped = source[next] === '\\';
    text += escaped ? unescaped(source[next + 1]) : source[next];
    next += escaped ? 2 : 1;
  }
  scan.found.push([text]);
  return next + 1;
}

function readTemplate(scan: Scan, at: number): number {
  const { source } = scan;
  const parts: (string | Hole)[] = [];
  let text = '';
  let next = at + 1;
  while (next < source.length && source[next] !== '`') {
    if (source.startsWith('${', next)) {
      parts.push(text, VALUE);
      [text, next] = ['', skipExpression(scan, next + 2)];
    } else {
      const escaped = source[next] === '\\';
      text += escaped ? unescaped(source[next + 1]) : source[next];
      next += escaped ? 2 : 1;
    }
  }
  scan.found.push([...parts, text]);
  return next + 1;
}

function advance(scan: Scan, at: number): number {
  const char = scan.source[at] ?? '';
  if (QUOTES.has(char)) return readQuoted(scan, at);
  if (char === '`') return readTemplate(scan, at);
  return skipComment(scan, at) ?? at + 1;
}

function skipExpression(scan: Scan, at: number): number {
  let depth = 1;
  let next = at;
  while (next < scan.source.length && depth > 0) {
    const char = scan.source[next];
    depth += char === '{' ? 1 : char === '}' ? -1 : 0;
    next = depth === 0 ? next + 1 : advance(scan, next);
  }
  return next;
}

const literalGlobs = (source: string): Glob[] => {
  const scan: Scan = { source, found: [] };
  for (let at = 0; at < source.length; at = advance(scan, at));
  return scan.found
    .flatMap((parts) => linesOf(globOf(parts)).map(openEnded))
    .filter((glob) => glob.filter((token) => !isHole(token) && LETTER.test(token)).length >= MIN_LETTERS);
};

const signalGlob = (span: string): Glob =>
  globOf(span.split(SIGNAL_HOLE).map((part, at) => (at % 2 === 0 ? part : part === '...' ? REST : VALUE)));

const signalCells = (reference: string): string[] => {
  const lines = reference.split('\n');
  return lines.flatMap((line, at) => {
    const header = lines.slice(0, at).findLast((above) => SIGNAL_HEADER.test(above) || !TABLE_ROW.test(above));
    const inSignalTable = header !== undefined && SIGNAL_HEADER.test(header) && !SEPARATOR_ROW.test(line);
    return inSignalTable && TABLE_ROW.test(line) ? [(line.split(CELL_SEPARATOR)[1] ?? '').trim()] : [];
  });
};

const signalSpans = (reference: string): string[] =>
  signalCells(reference)
    .filter((cell) => !cell.startsWith(NO_LINE))
    .flatMap((cell) => [...cell.matchAll(SPAN)].map(([, span = '']) => span.replaceAll('\\|', '|')));

const absorbs = (hole: Hole, token: string | Hole | undefined): boolean =>
  token !== undefined && (hole === REST || isHole(token) || !SPACE.test(token));

const NO_MATCH = -1;

const better = (...counts: readonly number[]): number => Math.max(NO_MATCH, ...counts);

const alignedLetters = (left: Glob, right: Glob): number => {
  const memo = new Map<number, number>();
  const step = (i: number, j: number): number => {
    const key = i * (right.length + 1) + j;
    const known = memo.get(key);
    if (known !== undefined) return known;
    const found = stepOnce(i, j);
    memo.set(key, found);
    return found;
  };
  const stepOnce = (i: number, j: number): number => {
    if (i === left.length && j === right.length) return 0;
    return holeStep(i, j) ?? (left[i] === right[j] ? sameChar(i, j) : NO_MATCH);
  };
  const holeStep = (i: number, j: number): number | undefined => {
    const [here, there] = [left[i], right[j]];
    if (isHole(here)) return better(step(i + 1, j), absorbs(here, there) ? step(i, j + 1) : NO_MATCH);
    if (isHole(there)) return better(step(i, j + 1), absorbs(there, here) ? step(i + 1, j) : NO_MATCH);
    return undefined;
  };
  const sameChar = (i: number, j: number): number => {
    const rest = step(i + 1, j + 1);
    return rest === NO_MATCH ? NO_MATCH : rest + Number(LETTER.test(left[i] as string));
  };
  return step(0, 0);
};

const matches = (signal: Glob, literal: Glob): boolean => alignedLetters(signal, literal) >= MIN_LETTERS;

const unprintedSignals = (spans: readonly string[], globs: readonly Glob[]): string[] =>
  spans.filter((span) => !globs.some((glob) => matches(signalGlob(span), glob)));

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.ts') && !full.endsWith('.test.ts') ? [full] : [];
  });

const shippedGlobs = (): Glob[] =>
  SOURCE_FOLDERS.flatMap((folder) => sourceFiles(path.join(REPO_ROOT, folder))).flatMap((file) =>
    literalGlobs(readFileSync(file, 'utf8')),
  );

const referenceSpans = (): string[] =>
  readdirSync(REFERENCES).flatMap((name) => signalSpans(readFileSync(path.join(REFERENCES, name), 'utf8')));

describe('success cases', () => {
  it('finds every backticked signal of the references among the strings the binary prints', () => {
    // ARRANGE
    const spans = referenceSpans();

    // ACT
    const unprinted = unprintedSignals(spans, shippedGlobs());

    // ASSERT
    expect(spans.length).toBeGreaterThan(40);
    expect(unprinted).toEqual([]);
  });
});

describe('failure cases', () => {
  it('flags a signal no literal prints and a signal that only shares a word with one', () => {
    // ARRANGE
    const source = "const a = 'commonjs';\nconst b = `conflict ${reason} ${kind}:${path}`;";
    const spans = ['package.json: type is "commonjs"', 'conflict unknown json:package.json#/scripts/<name>'];

    // ACT
    const unprinted = unprintedSignals(spans, literalGlobs(source));

    // ASSERT
    expect(unprinted).toEqual(['package.json: type is "commonjs"']);
  });

  it('flags a signal that is only the start of a printed line unless it ends in a hole', () => {
    // ARRANGE
    const source = 'lines.push(`    ${path} exists and is not a file`);';
    const spans = ['<path> exists', '<path> exists ...', '<path> exists and is not a file'];

    // ACT
    const unprinted = unprintedSignals(spans, literalGlobs(source));

    // ASSERT
    expect(unprinted).toEqual(['<path> exists']);
  });
});

describe('edge cases', () => {
  it('reads only Signal tables, skips a No line row, and unescapes a pipe inside a span', () => {
    // ARRANGE
    const reference = [
      '| Situation | Fix |',
      '| --------- | --- |',
      '| `not a signal` | x |',
      '',
      '| Signal | Answer |',
      '| ------ | ------ |',
      '| `first` with `second` | x |',
      '| No line: `skipped span` | x |',
      '| `a \\| b` | x |',
    ].join('\n');

    // ACT
    const spans = signalSpans(reference);

    // ASSERT
    expect(spans).toEqual(['first', 'second', 'a | b']);
  });

  it('splits a literal at each newline, trims each line and drops a line with fewer than three letters', () => {
    // ARRANGE
    const source =
      "const a = `${x}: ${y}`;\nconst b = 'conflict hooks core.hooksPath\\n    a ${not} hole';\n// 'in a comment'";
    const spans = ['conflict hooks core.hooksPath', 'a ${not} hole', 'x: y', 'in a comment'];

    // ACT
    const unprinted = unprintedSignals(spans, literalGlobs(source));

    // ASSERT
    expect(unprinted).toEqual(['x: y', 'in a comment']);
  });
});
