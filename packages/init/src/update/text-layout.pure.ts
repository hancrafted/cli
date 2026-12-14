import type { LaidOut, TextLayout } from './text-layout.types.ts';

const BYTE_ORDER_MARK = '﻿';

export function splitLayout(text: string): LaidOut {
  const byteOrderMark = text.startsWith(BYTE_ORDER_MARK);
  const unmarked = byteOrderMark ? text.slice(BYTE_ORDER_MARK.length) : text;
  const firstBreak = unmarked.indexOf('\n');
  const lineEnding = firstBreak > 0 && unmarked[firstBreak - 1] === '\r' ? '\r\n' : '\n';
  return { layout: { byteOrderMark, lineEnding }, body: unmarked.replaceAll('\r\n', '\n') };
}

export const withLayout = (body: string, { byteOrderMark, lineEnding }: TextLayout): string =>
  `${byteOrderMark ? BYTE_ORDER_MARK : ''}${lineEnding === '\n' ? body : body.replaceAll('\n', lineEnding)}`;
