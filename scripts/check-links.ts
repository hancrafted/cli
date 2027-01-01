import { globSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { Lexer, walkTokens, type Token } from 'marked';

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HTML_TARGET = /\s(?:href|src)=(?:"([^"]*)"|'([^']*)')/g;
const HTML_ANCHOR = /\s(?:id|name)=(?:"([^"]*)"|'([^']*)')/g;
const OUTSIDE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  void walkTokens(Lexer.lex(text.replace(FRONTMATTER, '')), (token) => {
    tokens.push(token);
  });
  return tokens;
}

const htmlValues = (token: Token, pattern: RegExp): string[] =>
  token.type === 'html'
    ? [...token.raw.replace(HTML_COMMENT, '').matchAll(pattern)].map(([, double, single]) => double ?? single ?? '')
    : [];

function targetsOf(token: Token): string[] {
  const isLink = token.type === 'link' || token.type === 'image' || token.type === 'def';
  return isLink && 'href' in token ? [String(token.href)] : htmlValues(token, HTML_TARGET);
}

const plainText = (token: Token): string =>
  'tokens' in token && token.tokens !== undefined
    ? token.tokens.map(plainText).join('')
    : 'text' in token && token.type !== 'html'
      ? String(token.text)
      : '';

function anchorsOf(text: string): Set<string> {
  const anchors = new Set<string>();
  for (const token of tokensOf(text)) {
    for (const anchor of htmlValues(token, HTML_ANCHOR)) anchors.add(anchor);
    if (token.type !== 'heading') continue;
    const slug = plainText(token)
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      .replaceAll(' ', '-');
    let repeat = 0;
    while (anchors.has(repeat === 0 ? slug : `${slug}-${repeat}`)) repeat += 1;
    anchors.add(repeat === 0 ? slug : `${slug}-${repeat}`);
  }
  return anchors;
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function existsWithThisCase(path: string): boolean {
  if (path === '.') return true;
  const parent = dirname(path);
  if (!existsWithThisCase(parent)) return false;
  try {
    return readdirSync(parent).includes(basename(path));
  } catch {
    return false;
  }
}

function fileOf(document: string, address: string): string {
  const path = decoded(address.replace(/\?.*$/, ''));
  if (path === '') return document;
  return join(path.startsWith('/') ? '.' : dirname(document), path).replace(/(?<=.)\/$/, '');
}

function isDead(document: string, target: string): boolean {
  const [address = '', anchor] = target.split('#');
  const file = fileOf(document, address);
  if (file.startsWith('..') || !existsWithThisCase(file)) return true;
  if (anchor === undefined || !file.endsWith('.md')) return false;
  return !anchorsOf(readFileSync(file, 'utf8')).has(decoded(anchor));
}

function problemsOf(pattern: string): string[] {
  const documents = globSync(pattern).toSorted();
  if (documents.length === 0) return [`${pattern}: matches no document`];
  return documents.flatMap((document) =>
    [...new Set(tokensOf(readFileSync(document, 'utf8')).flatMap(targetsOf))]
      .filter((target) => !OUTSIDE.test(target) && isDead(document, target))
      .map((target) => `${document}: dead link ${target}`),
  );
}

const patterns = process.argv.slice(2);
const problems = patterns.length === 0 ? ['name at least one document'] : patterns.flatMap(problemsOf);
for (const problem of problems) console.error(problem);
process.exitCode = problems.length === 0 ? 0 : 1;
