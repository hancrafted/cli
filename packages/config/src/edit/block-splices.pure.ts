import type { BlockItem, ListChange, Source, Splice } from './edit.types.ts';
import { renderedText } from './rendered.pure.ts';
import { afterSpaces, deletion, insertion, lineEnd } from './source.pure.ts';

export const itemDeletions = (source: Source, items: readonly BlockItem[]): Splice[] =>
  items.map(({ dash, end }) => deletion(dash, afterSpaces(source, end)));

export function blockListSplices(
  source: Source,
  items: readonly BlockItem[],
  { start, removedCount, added }: ListChange,
): Splice[] {
  const neighbour = items[start] ?? items[start - 1];
  const texts = added.map((text) => renderedText(text, source.text[neighbour.start]));
  const replacedCount = Math.min(removedCount, added.length);
  const end = start + replacedCount;
  const replaced = items
    .slice(start, end)
    .map((item, index) => ({ from: item.start, to: item.end, text: texts[index] }));
  const deleted = itemDeletions(source, items.slice(end, start + removedCount));
  const more = texts.slice(replacedCount);
  const lineStart = `${source.lineBreak}${' '.repeat(neighbour.indent)}`;
  const inserted =
    end === 0
      ? insertion(items[0].dash, more.map((text) => `- ${text}${lineStart}`).join(''))
      : insertion(lineEnd(source, items[end - 1].end), more.map((text) => `${lineStart}- ${text}`).join(''));
  return [...replaced, ...deleted, ...(more.length === 0 ? [] : [inserted])];
}
