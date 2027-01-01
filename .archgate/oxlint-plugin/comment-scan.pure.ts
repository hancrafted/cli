import type { Frame, Scan } from './comment-scan.types.ts';

export const frame = (mode: Frame['mode'], nested = true, closing = false): Frame => ({
  mode,
  depth: 0,
  nested,
  closing,
});
export const top = (s: Scan) => s.stack[s.stack.length - 1];

function readLineComment(s: Scan): void {
  const found = s.src.indexOf('\n', s.i);
  const end = found < 0 ? s.src.length : found;
  s.comments.push({
    block: false,
    start: s.i,
    end,
    body: s.src.slice(s.i + 2, end),
  });
  s.i = end;
}

function readBlockComment(s: Scan): void {
  const close = s.src.indexOf('*/', s.i + 2);
  const bodyEnd = close < 0 ? s.src.length : close;
  const end = close < 0 ? s.src.length : close + 2;
  s.comments.push({
    block: true,
    start: s.i,
    end,
    body: s.src.slice(s.i + 2, bodyEnd),
  });
  s.i = end;
}

export function readCommentAt(s: Scan): boolean {
  const pair = s.src.slice(s.i, s.i + 2);
  if (pair === '//') readLineComment(s);
  else if (pair === '/*') readBlockComment(s);
  else return false;
  return true;
}

export function skipQuoted(s: Scan, quote: string, escapes: boolean): void {
  s.i++;
  while (s.i < s.src.length) {
    const ch = s.src[s.i];
    if (escapes && ch === '\\') s.i += 2;
    else if (ch === quote) {
      s.i++;
      return;
    } else if (escapes && ch === '\n') return;
    else s.i++;
  }
}

export function openExpression(s: Scan): void {
  s.stack.push(frame('code'));
  s.i++;
  s.valueBefore = false;
}
