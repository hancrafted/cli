import type { FlowEntry, Source, Splice } from './edit.types.ts';
import { afterSpaces, insertion, lineEnd, textBeforeOnLine } from './source.pure.ts';

const ONLY_SPACE = /^[ \t]*$/;
const SPACE_OR_COMMENT = /^[ \t]*(?:#.*)?$/;

const startsItsLine = (source: Source, { start }: FlowEntry): boolean =>
  ONLY_SPACE.test(textBeforeOnLine(source, start));

function endsItsLine(source: Source, { end, comma }: FlowEntry): boolean {
  const after = comma === undefined ? end : comma + 1;
  return SPACE_OR_COMMENT.test(source.text.slice(after, lineEnd(source, after)));
}

export function insertedAfter(source: Source, entry: FlowEntry, texts: readonly string[]): Splice[] {
  const { start, end, comma } = entry;
  if (!startsItsLine(source, entry) || !endsItsLine(source, entry)) {
    return [insertion(end, texts.map((text) => `, ${text}`).join(''))];
  }
  const lineStart = `${source.lineBreak}${textBeforeOnLine(source, start)}`;
  const lines = texts.map((text) => `${lineStart}${text}`).join(',');
  const added = insertion(lineEnd(source, comma ?? end), comma === undefined ? lines : `${lines},`);
  return comma === undefined ? [insertion(end, ','), added] : [added];
}

export function insertedIntoEmpty(source: Source, bracket: number, text: string): Splice {
  const end = afterSpaces(source, bracket + 1);
  const padding = source.text[bracket] === '{' ? ' ' : '';
  if (end === lineEnd(source, end)) return { from: bracket + 1, to: end, text: `${padding}${text}` };
  const gap = source.text[end] === '#' ? ' ' : padding;
  return { from: bracket + 1, to: end, text: `${padding}${text}${gap}` };
}
