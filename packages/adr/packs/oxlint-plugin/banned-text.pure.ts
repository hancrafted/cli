import type { BannedText, Finding } from './plugin.types.ts';

const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

export const bannedTextIn = (text: string, banned: readonly BannedText[], advice: string): readonly Finding[] =>
  text.split('\n').flatMap((line, index) => {
    if (COMMENT_LINE.test(line)) return [];
    return banned.flatMap(({ pattern, what }) => {
      const found = pattern.exec(line)?.[0].trim();
      return found === undefined ? [] : [{ line: index + 1, message: `'${found}' is ${what} — ${advice}.` }];
    });
  });
