import { linesWithoutUnseen } from '../text/visible-text.pure.ts';

const BACKTICKS = /`+/g;

const SHORTEST_FENCE = 3;

export function codeBlock(text: string, mostCharacters: number): readonly string[] {
  const clean = linesWithoutUnseen(text).trimEnd();
  const shown = clean.length > mostCharacters ? `…${clean.slice(clean.length - mostCharacters)}` : clean;
  const longest = Math.max(0, ...(shown.match(BACKTICKS) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(SHORTEST_FENCE, longest + 1));
  return [fence, ...shown.split('\n'), fence];
}
