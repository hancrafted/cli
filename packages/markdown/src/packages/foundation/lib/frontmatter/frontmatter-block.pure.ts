const FENCE = '---';

const BYTE_ORDER_MARK = '﻿';

function isFence(line: string | undefined): boolean {
  return line !== undefined && line.trimEnd() === FENCE;
}

export function frontmatterBlock(
  text: string,
): { kind: 'absent'; body: string } | { kind: 'unterminated' } | { kind: 'present'; text: string; body: string } {
  const unmarked = text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
  const lines = unmarked.split('\n');
  if (!isFence(lines[0])) return { kind: 'absent', body: unmarked };

  const closing = lines.findIndex((line, index) => index > 0 && isFence(line));
  if (closing === -1) return { kind: 'unterminated' };

  return {
    kind: 'present',
    text: lines
      .slice(1, closing)
      .map((line) => line.replace(/\r$/, ''))
      .join('\n'),
    body: lines.slice(closing + 1).join('\n'),
  };
}
