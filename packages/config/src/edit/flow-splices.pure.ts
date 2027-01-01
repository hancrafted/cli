import type { FlowEntry, ListChange, Source, Splice } from './edit.types.ts';
import { renderedText } from './rendered.pure.ts';
import { afterSpaces, deletion, insertion, lineEnd, textBeforeOnLine } from './source.pure.ts';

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

function insertedBefore(source: Source, entry: FlowEntry, texts: readonly string[]): Splice {
  const gap = startsItsLine(source, entry) ? `${source.lineBreak}${textBeforeOnLine(source, entry.start)}` : ' ';
  return insertion(entry.start, texts.map((text) => `${text},${gap}`).join(''));
}

export function insertedIntoEmpty(source: Source, bracket: number, text: string): Splice {
  const end = afterSpaces(source, bracket + 1);
  const isClosedHere = '[]{}'.includes(source.text[end]);
  return { from: bracket + 1, to: end, text: isClosedHere ? text : `${text} ` };
}

function deleted(source: Source, entries: readonly FlowEntry[], range: { from: number; to: number }): Splice[] {
  const isFollowed = entries[range.to - 1].comma !== undefined;
  const commas = entries.slice(Math.max(range.from - (isFollowed ? 0 : 1), 0), range.to);
  return [
    ...entries.slice(range.from, range.to).map(({ start, end }) => deletion(start, end)),
    ...commas.flatMap((entry) => {
      if (entry.comma === undefined) return [];
      const end = afterSpaces(source, entry.comma + 1);
      const isAloneBeforeComment = entry.start >= entries[range.from].start && startsItsLine(source, entry);
      const keepsSpace = source.text[end] === '#' && !isAloneBeforeComment;
      return [deletion(entry.comma, keepsSpace ? entry.comma + 1 : end)];
    }),
  ];
}

export function flowListSplices(
  source: Source,
  { bracket, entries }: { bracket: number; entries: readonly FlowEntry[] },
  { start, removedCount, added }: ListChange,
): Splice[] {
  const neighbour = entries[start] ?? entries[start - 1];
  const quotedLike = neighbour === undefined ? '' : source.text[neighbour.start];
  const texts = added.map((text) => renderedText(text, quotedLike));
  if (neighbour === undefined) return [insertedIntoEmpty(source, bracket, texts.join(', '))];
  const replacedCount = Math.min(removedCount, added.length);
  const replaced = entries
    .slice(start, start + replacedCount)
    .map((entry, index) => ({ from: entry.start, to: entry.end, text: texts[index] }));
  const end = start + replacedCount;
  if (removedCount > replacedCount) {
    return [...replaced, ...deleted(source, entries, { from: end, to: start + removedCount })];
  }
  const more = texts.slice(replacedCount);
  if (more.length === 0) return replaced;
  return end === 0
    ? [insertedBefore(source, entries[0], more)]
    : [...replaced, ...insertedAfter(source, entries[end - 1], more)];
}
