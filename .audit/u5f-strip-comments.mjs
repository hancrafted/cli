import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const USAGE = 'usage: node .audit/u5f-strip-comments.mjs [file ...]   (default: every governed packages/eval file)';
const repo = path.resolve(import.meta.dirname, '..');
const { parseSync } = createRequire(path.join(repo, 'package.json'))('oxc-parser');

const AAA = ['ARRANGE', 'ACT', 'ASSERT'];
const REFERENCE_BARE = /^\/ <reference (?:path|types|lib|no-default-lib)="[^"]*" \/>$/;
const SUPPRESSION = /^\s*(?:(?:eslint|oxlint)-(?:disable|enable)|fallow-(?:ignore|override-threshold))\b/;
const POINTER = /^\s*(?:decision|spec|evidence|debt):/;

function governedFiles() {
  const listed = execFileSync('git', ['ls-files', '-z', '--', ':(glob)packages/eval/evals/**/*.ts'], { cwd: repo, encoding: 'utf8' });
  return listed
    .split('\0')
    .filter(Boolean)
    .filter((file) => !/(?:^|\/)fixtures\//.test(file) && !/\.generated\./.test(file))
    .sort();
}

function keepText(comment) {
  const body = comment.value;
  const trimmed = body.trim();
  if (comment.type === 'Line') {
    if (AAA.includes(trimmed)) return `// ${trimmed}`;
    for (const marker of AAA) if (new RegExp(`^${marker}\\b`).test(trimmed)) return `// ${marker}`;
    if (/^\/ <reference\b/.test(body)) return REFERENCE_BARE.test(trimmed) ? `//${body.trimEnd()}` : null;
    if (trimmed.startsWith('@ts-expect-error')) return '// @ts-expect-error';
  }
  if (SUPPRESSION.test(body) || POINTER.test(body)) return 'verbatim';
  return null;
}

const commentsOf = (file, source) => {
  const result = parseSync(file, source, { lang: 'ts', sourceType: 'module' });
  if (result.errors.length > 0) throw new Error(`parse errors in ${file}: ${result.errors[0].message}`);
  return result.comments;
};

function editsFor(source, comments) {
  const edits = [];
  for (const comment of comments) {
    const keep = keepText(comment);
    if (keep === 'verbatim') continue;
    const lineStart = source.lastIndexOf('\n', comment.start - 1) + 1;
    const newline = source.indexOf('\n', comment.end);
    const lineEnd = newline < 0 ? source.length : newline;
    const before = source.slice(lineStart, comment.start);
    const after = source.slice(comment.end, lineEnd);
    if (keep !== null) {
      if (source.slice(comment.start, comment.end) !== keep) edits.push([comment.start, comment.end, keep]);
    } else if (!before.trim() && !after.trim()) edits.push([lineStart, newline < 0 ? source.length : newline + 1, '']);
    else if (!after.trim()) edits.push([comment.start - (before.length - before.trimEnd().length), comment.end, '']);
    else edits.push([comment.start, comment.end + (after.length - after.trimStart().length), '']);
  }
  return edits;
}

const arguments_ = process.argv.slice(2);
if (arguments_.includes('--help')) {
  console.error(USAGE);
  process.exit(2);
}
const files = arguments_.length > 0 ? arguments_ : governedFiles();
let touched = 0;
for (const file of files) {
  const absolute = path.resolve(repo, file);
  const source = readFileSync(absolute, 'utf8');
  const edits = editsFor(source, commentsOf(file, source));
  if (edits.length === 0) continue;
  let next = source;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) next = next.slice(0, start) + text + next.slice(end);
  const left = commentsOf(file, next).filter((comment) => keepText(comment) === null);
  if (left.length > 0) throw new Error(`${file}: ${left.length} comment(s) left`);
  writeFileSync(absolute, next);
  touched += 1;
  console.log(`stripped ${file}`);
}
console.log(`touched ${touched} of ${files.length}`);
