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
    .flatMap((parts) => linesOf(globOf(parts)))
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

type Ends = ReadonlyMap<number, number>;

const NONE: Ends = new Map();

const merged = (...all: readonly Ends[]): Ends => {
  const best = new Map<number, number>();
  for (const [end, letters] of all.flatMap((ends) => [...ends]))
    best.set(end, Math.max(letters, best.get(end) ?? NO_MATCH));
  return best;
};

const plus = (ends: Ends, letters: number): Ends => new Map([...ends].map(([end, count]) => [end, count + letters]));

const shifted = (ends: Ends, by: number): Ends => new Map([...ends].map(([end, count]) => [end + by, count]));

type Filling = (at: number) => Ends;

const alignments = (signal: Glob, literal: Glob, fill?: Filling): Ends => {
  const memo = new Map<number, Ends>();
  const step = (i: number, j: number): Ends => {
    const key = i * (literal.length + 1) + j;
    const known = memo.get(key) ?? stepOnce(i, j);
    memo.set(key, known);
    return known;
  };
  const filled = (i: number, j: number): Ends =>
    fill === undefined ? NONE : merged(...[...fill(i)].map(([end, letters]) => plus(step(end, j + 1), letters)));
  const stepOnce = (i: number, j: number): Ends => {
    if (j === literal.length) return new Map([[i, 0]]);
    const [here, there] = [signal[i], literal[j]];
    if (isHole(here)) return merged(step(i + 1, j), absorbs(here, there) ? step(i, j + 1) : NONE);
    if (isHole(there)) return merged(step(i, j + 1), absorbs(there, here) ? step(i + 1, j) : NONE, filled(i, j));
    if (here !== there) return NONE;
    return plus(step(i + 1, j + 1), Number(LETTER.test(here)));
  };
  return step(0, 0);
};

const wholeSignal = (signal: Glob, ends: Ends): number =>
  Math.max(NO_MATCH, ...[...ends].filter(([end]) => signal.slice(end).every(isHole)).map(([, letters]) => letters));

const fillings = (signal: Glob, fillers: readonly Glob[]): Filling => {
  const cache = new Map<number, Ends>();
  return (at) => {
    const known =
      cache.get(at) ??
      merged(
        ...fillers
          .filter((filler) => isHole(filler[0]) || filler[0] === signal[at])
          .map((filler) => shifted(alignments(signal.slice(at), filler), at)),
      );
    cache.set(at, known);
    return known;
  };
};

interface Printed {
  readonly globs: readonly Glob[];
  readonly reasons: ReadonlySet<string>;
}

const CONFLICT = 'conflict ';
const CONFLICT_WORD = /^conflict ([a-z]+) /;
const CONFLICT_READS = /`conflict \$\{[\w.]*?(\w+)\}/g;
const UNION_MEMBER = /'([a-z]+)'/g;

const fixedStart = (glob: Glob): string => {
  const hole = glob.findIndex(isHole);
  return (hole === -1 ? glob : glob.slice(0, hole)).join('');
};

const unionOf = (sources: readonly string[], property: string): string[] =>
  sources.flatMap((source) =>
    [...source.matchAll(new RegExp(`\\b${property}: ((?:'[a-z]+'(?: \\| )?)+)`, 'g'))].flatMap(([, union = '']) =>
      [...union.matchAll(UNION_MEMBER)].map(([, member = '']) => member),
    ),
  );

const conflictReasons = (sources: readonly string[], globs: readonly Glob[]): Set<string> =>
  new Set([
    ...globs.flatMap((glob) => CONFLICT_WORD.exec(fixedStart(glob))?.slice(1) ?? []),
    ...sources.flatMap((source) =>
      [...source.matchAll(CONFLICT_READS)].flatMap(([, property = '']) => unionOf(sources, property)),
    ),
  ]);

const printedBy = (sources: readonly string[]): Printed => {
  const globs = sources.flatMap(literalGlobs);
  return { globs, reasons: conflictReasons(sources, globs) };
};

const printedLetters = (signal: Glob, literal: Glob, fill: Filling): number => {
  const plain = wholeSignal(signal, alignments(signal, literal));
  return plain >= MIN_LETTERS ? plain : wholeSignal(signal, alignments(signal, literal, fill));
};

const namesAReason = (span: string, reasons: ReadonlySet<string>): boolean =>
  !span.startsWith(CONFLICT) || reasons.has(span.slice(CONFLICT.length).split(' ')[0] ?? '');

const isPrinted = (span: string, { globs, reasons }: Printed): boolean => {
  const signal = signalGlob(span);
  const fill = fillings(signal, globs);
  return namesAReason(span, reasons) && globs.some((glob) => printedLetters(signal, glob, fill) >= MIN_LETTERS);
};

const unprintedSignals = (spans: readonly string[], printed: Printed): string[] =>
  spans.filter((span) => !isPrinted(span, printed));

const sourceFiles = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith('.ts') && !full.endsWith('.test.ts') ? [full] : [];
  });

const shippedSources = (): string[] =>
  SOURCE_FOLDERS.flatMap((folder) => sourceFiles(path.join(REPO_ROOT, folder))).map((file) =>
    readFileSync(file, 'utf8'),
  );

const referenceSpans = (): string[] =>
  readdirSync(REFERENCES).flatMap((name) => signalSpans(readFileSync(path.join(REFERENCES, name), 'utf8')));

const shipped = printedBy(shippedSources());

const WRONG_SIGNALS: readonly (readonly [string, string])[] = [
  ['package.json: type is "commonjs"', 'a line the binary stopped printing'],
  ['conflict edited skill:<name> the installed folder differs', 'a conflict line with words after its key'],
  ['<file>: the harness:begin..harness:end block holds other text', 'a block line the binary never printed'],
  ['note: ESLint config at eslint.config.mjs stays as it is', 'a note without the words init prints after it'],
  ['conflict obstructed <path> exists and is a folder', 'a detail line run into its conflict line'],
  ['conflict hooks core.hooksPath is /dev/null', 'words after a line that ends at core.hooksPath'],
  ['no longer shipped: <name>', 'only the start of a line that goes on'],
  ['warning: the tracker labels are missing', 'a warning no notice prints'],
  ['conflict frobnicated <path>', 'a reason no conflict line prints'],
  ['conflict renamed file:<path>', 'another reason no conflict line prints'],
  ['conflict ...', 'a conflict line with no reason'],
  ['harness.config.json "ciBinary" must be a string', 'a ciBinary problem no check prints'],
  ['skipped: a run with --keep writes with init', 'a reworded skipped line'],
  ['update: --adopt takes no --check', 'only the start of the line that goes on after a colon'],
  ['conflict edited folder:<folder>; answer with --keep=<folder>', 'the other flag in an adopt note'],
  ['effect npm install --save-dev <name>@latest and husky', 'words after the list of specs'],
  ['conflict command docs/drive/binding.yml is missing', 'a command conflict no command check prints'],
  ['warning: Could not create the issue-tracker labels with npm', 'a notice that names the wrong tool'],
  ['harness.config.json "integrations" names <x>, which this binary knows', 'the integrations line turned around'],
  ['update: a bare --force and --force=<path> clash', 'a reworded usage error'],
  ['<x> <y> <z>', 'holes and no words'],
  ['abc', 'a word no line prints alone'],
];

describe('success cases', () => {
  it('finds every backticked signal of the references among the strings the binary prints', () => {
    // ARRANGE
    const spans = referenceSpans();

    // ACT
    const unprinted = unprintedSignals(spans, shipped);

    // ASSERT
    expect(spans.length).toBeGreaterThan(70);
    expect(unprinted).toEqual([]);
  });

  it('fills the hole of a printed line with another literal, one level deep', () => {
    // ARRANGE
    const source = "io.out(`warning: ${message}\\n`);\nconst message = 'Could not create the labels';";
    const spans = ['warning: Could not create the labels', 'warning: Could not ...'];

    // ACT
    const unprinted = unprintedSignals(spans, printedBy([source]));

    // ASSERT
    expect(unprinted).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(WRONG_SIGNALS)('flags %s: %s', (span) => {
    // ARRANGE
    const spans = [span];

    // ACT
    const unprinted = unprintedSignals(spans, shipped);

    // ASSERT
    expect(unprinted).toEqual(spans);
  });

  it('flags a signal no literal prints and a conflict reason the code never prints', () => {
    // ARRANGE
    const source =
      "type Why = { why: 'unknown' | 'edited' };\nconst a = 'commonjs';\nconst b = `conflict ${decision.why} ${key}`;";
    const spans = [
      'package.json: type is "commonjs"',
      'conflict unknown json:package.json#/scripts/<name>',
      'conflict frobnicated json:package.json#/scripts/<name>',
    ];

    // ACT
    const unprinted = unprintedSignals(spans, printedBy([source]));

    // ASSERT
    expect(unprinted).toEqual([
      'package.json: type is "commonjs"',
      'conflict frobnicated json:package.json#/scripts/<name>',
    ]);
  });

  it('flags a signal that is only the start of a printed line, or runs past a trailing hole, unless it ends in ...', () => {
    // ARRANGE
    const source = 'lines.push(`    ${path} exists and is not a file`, `conflict obstructed ${path}`);';
    const spans = [
      '<path> exists',
      '<path> exists ...',
      '<path> exists and is not a file',
      'conflict obstructed <path> exists',
      'conflict obstructed <path>',
    ];

    // ACT
    const unprinted = unprintedSignals(spans, printedBy([source]));

    // ASSERT
    expect(unprinted).toEqual(['<path> exists', 'conflict obstructed <path> exists']);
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
    const unprinted = unprintedSignals(spans, printedBy([source]));

    // ASSERT
    expect(unprinted).toEqual(['x: y', 'in a comment']);
  });

  it('fills a hole with a literal only one level deep', () => {
    // ARRANGE
    const source = "const a = `update: ${message}`;\nconst b = `--keep ${what}`;\nconst c = 'names a path';";
    const spans = ['update: --keep <x>', 'update: --keep names a path'];

    // ACT
    const unprinted = unprintedSignals(spans, printedBy([source]));

    // ASSERT
    expect(unprinted).toEqual(['update: --keep names a path']);
  });
});
