import type { Source, Splice } from './edit.types.ts';

const DELETED = '\0';
const LINES_LEFT_EMPTY = /^[ \t\0]*\0[ \t\0]*(?:\r?\n|$)/gm;
const DELETIONS = /\0/g;

export const sourceOf = (text: string): Source => ({ text, lineBreak: text.includes('\r\n') ? '\r\n' : '\n' });

export const insertion = (at: number, text: string): Splice => ({ from: at, to: at, text });

export const deletion = (from: number, to: number): Splice => ({ from, to, text: DELETED });

export function spliced(text: string, splices: readonly Splice[]): string {
  let rest = 0;
  let result = '';
  for (const { from, to, text: replacement } of splices.toSorted((one, other) => one.from - other.from)) {
    result += text.slice(rest, from) + replacement;
    rest = to;
  }
  return (result + text.slice(rest)).replace(LINES_LEFT_EMPTY, '').replace(DELETIONS, '');
}

export function beforeLineBreak({ text }: Source, offset: number): number {
  if (text[offset - 1] !== '\n') return offset;
  return text[offset - 2] === '\r' ? offset - 2 : offset - 1;
}

export function lineEnd(source: Source, offset: number): number {
  const start = beforeLineBreak(source, offset);
  if (start !== offset) return start;
  const end = source.text.indexOf('\n', offset);
  return end === -1 ? source.text.length : beforeLineBreak(source, end + 1);
}

export function textBeforeOnLine({ text }: Source, offset: number): string {
  return text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
}

export function afterSpaces({ text }: Source, offset: number): number {
  let end = offset;
  while (text[end] === ' ' || text[end] === '\t') end += 1;
  return end;
}
