import { inOneLine } from '../text/visible-text.pure.ts';

const LONGEST = 1000;

const BACKTICKS = /`+/g;

export function codeSpan(text: string, mostCharacters: number = LONGEST): string {
  const line = inOneLine(text);
  const shown = line.length > mostCharacters ? `${line.slice(0, mostCharacters)}…` : line;
  const longest = Math.max(0, ...(shown.match(BACKTICKS) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${shown} ${fence}`;
}
