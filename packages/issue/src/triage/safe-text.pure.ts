const LONGEST = 1000;

const SPACING = /[\s\p{Cc}\p{Cf}]+/gu;

const BACKTICKS = /`+/g;

export function codeSpan(text: string, mostCharacters: number = LONGEST): string {
  const line = text.replace(SPACING, ' ').trim();
  const shown = line.length > mostCharacters ? `${line.slice(0, mostCharacters)}…` : line;
  const longest = Math.max(0, ...(shown.match(BACKTICKS) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${shown} ${fence}`;
}
