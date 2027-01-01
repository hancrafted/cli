import { frame, readCommentAt, skipQuoted, top } from './comment-scan.pure.ts';
import type { Scan } from './comment-scan.types.ts';

const TYPE_PARAMETER = /^(?:const\s+)?[A-Za-z_$][\w$.:-]*(?:\s+extends\b|\s*,|\s+=\s)/;
const GENERIC_ARROW_PARAMETERS = /^[A-Za-z_$][\w$]*>\s*\((?:[^()]|\([^()]*\))*\)\s*(?::[^=]*)?=>/;
const REGEX_AFTER_WORDS = new Set([
  'return',
  'typeof',
  'instanceof',
  'in',
  'of',
  'new',
  'delete',
  'void',
  'throw',
  'case',
  'do',
  'else',
  'yield',
  'await',
]);

function skipRegexBody(s: Scan): void {
  let inClass = false;
  while (s.i < s.src.length && s.src[s.i] !== '\n') {
    const ch = s.src[s.i];
    if (ch === '\\') s.i++;
    else if ('[]'.includes(ch)) inClass = ch === '[';
    else if (ch === '/' && !inClass) return;
    s.i++;
  }
}

function skipRegex(s: Scan): void {
  s.i++;
  skipRegexBody(s);
  s.i++;
  while (/[a-z]/.test(s.src[s.i] ?? '')) s.i++;
}

function startsJsx(s: Scan): boolean {
  const rest = s.src.slice(s.i + 1, s.i + 120);
  if (rest.startsWith('>')) return true;
  if (TYPE_PARAMETER.test(rest)) return false;
  if (GENERIC_ARROW_PARAMETERS.test(rest)) return false;
  return /^[A-Za-z_$]/.test(rest);
}

function closeBrace(s: Scan): void {
  const current = top(s);
  s.i++;
  if (current.depth === 0 && current.nested) s.stack.pop();
  else current.depth--;
  s.valueBefore = true;
}

function readWord(s: Scan): void {
  const word = /^[\w$]+/.exec(s.src.slice(s.i))?.[0] ?? s.src[s.i];
  s.i += word.length;
  s.valueBefore = !REGEX_AFTER_WORDS.has(word);
}

function stepSlash(s: Scan): void {
  if (s.valueBefore) s.i++;
  else skipRegex(s);
  s.valueBefore = !s.valueBefore;
}

function opensJsxTag(s: Scan, ch: string): boolean {
  return ch === '<' && s.jsx && !s.valueBefore && startsJsx(s);
}

function stepPunctuation(s: Scan, ch: string): void {
  if ((ch === '+' || ch === '-') && s.src[s.i + 1] === ch) s.i += 2;
  else if (ch === '/') stepSlash(s);
  else if (opensJsxTag(s, ch)) {
    s.stack.push(frame('tag'));
    s.i++;
  } else {
    s.valueBefore = ')]'.includes(ch);
    s.i++;
  }
}

function stepQuoted(s: Scan, quote: string): void {
  skipQuoted(s, quote, true);
  s.valueBefore = true;
}

function openTemplate(s: Scan): void {
  s.stack.push(frame('template'));
  s.i++;
}

function openBrace(s: Scan): void {
  top(s).depth++;
  s.i++;
  s.valueBefore = false;
}

function stepWordOrPunctuation(s: Scan, ch: string): void {
  if (/[\w$]/.test(ch)) readWord(s);
  else stepPunctuation(s, ch);
}

const CODE_STEP: Record<string, (s: Scan, ch: string) => void> = {
  "'": stepQuoted,
  '"': stepQuoted,
  '`': openTemplate,
  '{': openBrace,
  '}': closeBrace,
};

export function stepCode(s: Scan): void {
  const ch = s.src[s.i];
  if (/\s/.test(ch)) s.i++;
  else if (!readCommentAt(s)) (CODE_STEP[ch] ?? stepWordOrPunctuation)(s, ch);
}

export function stepTemplate(s: Scan): void {
  const ch = s.src[s.i];
  if (ch === '\\') s.i += 2;
  else if (ch === '`') {
    s.stack.pop();
    s.i++;
    s.valueBefore = true;
  } else if (ch === '$' && s.src[s.i + 1] === '{') {
    s.stack.push(frame('code'));
    s.i += 2;
    s.valueBefore = false;
  } else s.i++;
}
