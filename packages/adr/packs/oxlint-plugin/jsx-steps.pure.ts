import { frame, openExpression, readCommentAt, skipQuoted, top } from './comment-scan.pure.ts';
import type { Scan } from './comment-scan.types.ts';

function closeElement(s: Scan, tagFrames: number): void {
  s.stack.splice(s.stack.length - tagFrames, tagFrames);
  if (top(s).mode === 'code') s.valueBefore = true;
}

function endTag(s: Scan): void {
  s.i++;
  if (top(s).closing) closeElement(s, 2);
  else s.stack[s.stack.length - 1] = frame('children');
}

export function stepTag(s: Scan): void {
  const ch = s.src[s.i];
  if (readCommentAt(s)) return;
  if (`"'`.includes(ch)) skipQuoted(s, ch, false);
  else if (ch === '{') openExpression(s);
  else if (ch === '/' && s.src[s.i + 1] === '>') {
    s.i += 2;
    closeElement(s, 1);
  } else if (ch === '>') endTag(s);
  else s.i++;
}

export function stepChildren(s: Scan): void {
  const ch = s.src[s.i];
  if (ch === '{') openExpression(s);
  else if (ch === '<') {
    const closing = s.src[s.i + 1] === '/';
    s.stack.push(frame('tag', true, closing));
    s.i += closing ? 2 : 1;
  } else s.i++;
}
