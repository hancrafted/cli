import { Lexer } from 'marked';
import { parseDocument } from '../../../foundation/read-corpus.ts';
import { END_MARKER, isMarker, START_MARKER } from './markers.pure.ts';
import type { RegionWrite } from './region.types.ts';

interface FoundMarker {
  readonly marker: string;
  readonly line: number;
}

const LINE = /[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g;

function lineBreaksIn(text: string): number {
  return text.split('\n').length - 1;
}

function topLevelMarkers(body: string): readonly FoundMarker[] {
  const found: FoundMarker[] = [];
  let line = 0;
  for (const token of Lexer.lex(body)) {
    const marker = token.raw.trim();
    if (token.type === 'html' && isMarker(marker)) found.push({ marker, line });
    line += lineBreaksIn(token.raw);
  }
  return found;
}

function markerCause(found: readonly FoundMarker[]): string {
  const seen = found.length === 0 ? 'neither' : found.map(({ marker }) => marker).join(' then ');
  return `it needs one line ${START_MARKER} and below it one line ${END_MARKER}, and has ${seen}; add them where the list belongs, each alone on its line and outside any code fence or list`;
}

function regionLines(entries: readonly string[], lineEnd: string): string {
  const list = entries.map((entry) => `${entry}${lineEnd}`).join('');
  return list === '' ? lineEnd : `${lineEnd}${list}${lineEnd}`;
}

export function newIndex(entries: readonly string[]): string {
  return `${START_MARKER}\n${regionLines(entries, '\n')}${END_MARKER}\n`;
}

export function withRegion(text: string, entries: readonly string[]): RegionWrite {
  const { frontmatter, body } = parseDocument(text);
  if (frontmatter.kind === 'unterminated') return { kind: 'refused', cause: 'its frontmatter is never closed' };

  const found = topLevelMarkers(body);
  const [start, end] = found;
  if (found.length !== 2 || start.marker !== START_MARKER || end.marker !== END_MARKER) {
    return { kind: 'refused', cause: markerCause(found) };
  }

  const lines = body.match(LINE) ?? [];
  const lineEnd = lines[start.line].replace(/^[^\r\n]*/, '');
  const above = text.slice(0, text.length - body.length) + lines.slice(0, start.line + 1).join('');
  return { kind: 'replaced', text: above + regionLines(entries, lineEnd) + lines.slice(end.line).join('') };
}
