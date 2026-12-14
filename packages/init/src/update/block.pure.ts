import type { BlockLocator, BlockSpan } from './block.types.ts';

export const marker = (block: Pick<BlockLocator, 'comment' | 'name'>, edge: 'begin' | 'end'): string => {
  const text = `harness:${edge}${block.name ? ` ${block.name}` : ''}`;
  return block.comment === 'html' ? `<!-- ${text} -->` : `# ${text}`;
};

const EDGE_NEWLINES = /^\n+|\n+$/g;

interface MarkerLine {
  readonly start: number;
  readonly end: number;
}

function markerLines(body: string, wanted: string): MarkerLine[] {
  const found: MarkerLine[] = [];
  let start = 0;
  for (const line of body.split('\n')) {
    if (line.trim() === wanted) found.push({ start, end: start + line.length });
    start += line.length + 1;
  }
  return found;
}

function onlyOne(found: readonly MarkerLine[], locator: BlockLocator): MarkerLine | undefined {
  if (found.length > 1) {
    const begin = marker(locator, 'begin');
    throw new Error(`${locator.path}: duplicate "${begin}" block markers, refusing to guess which block is ours`);
  }
  return found[0];
}

export function blockSpan(locator: BlockLocator, body: string): BlockSpan | undefined {
  const begin = marker(locator, 'begin');
  const end = marker(locator, 'end');
  const opening = onlyOne(markerLines(body, begin), locator);
  const closing = onlyOne(markerLines(body, end), locator);
  if (opening === undefined && closing === undefined) return undefined;
  if (opening === undefined || closing === undefined || closing.start < opening.end) {
    throw new Error(`${locator.path}: unpaired "${begin}" / "${end}" markers`);
  }
  return { from: opening.start, bodyFrom: opening.end, bodyTo: closing.start, to: closing.end };
}

export const blockBody = (body: string, span: BlockSpan): string =>
  body.slice(span.bodyFrom, span.bodyTo).replace(EDGE_NEWLINES, '');

export function renderBlock(locator: BlockLocator, text: string): string {
  const gap = locator.comment === 'html' ? '\n\n' : '\n';
  return `${marker(locator, 'begin')}${gap}${text.replaceAll('\r\n', '\n').replace(EDGE_NEWLINES, '')}${gap}${marker(locator, 'end')}`;
}
