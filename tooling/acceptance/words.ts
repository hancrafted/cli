import type { Variables } from './hancrafted.ts';

const WORD = /\{\{([^{}\n]+)\}\}/g;
const OPEN_TEXT = '{{any}}';

export const filledIn = (text: string, words: Variables): string =>
  text.replace(WORD, (found, word: string) => (Object.hasOwn(words, word) ? words[word] : found));

const wordsLeftIn = (text: string): string[] =>
  Array.from(new Set(text.match(WORD))).filter((word) => word !== OPEN_TEXT);

export function filledInCompletely(text: string, words: Variables): string {
  const filled = filledIn(text, words);
  const left = wordsLeftIn(filled);
  if (left.length > 0) throw new Error(`nobody defines ${left.join(', ')} in: ${text}`);
  return filled;
}

export function refuseUndefinedWords(expected: string, actual: string): void {
  const left = wordsLeftIn(expected).filter((word) => !actual.includes(word));
  if (left.length > 0)
    throw new Error(`the expected text holds ${left.join(', ')}, which nobody defines and the command did not write`);
}
