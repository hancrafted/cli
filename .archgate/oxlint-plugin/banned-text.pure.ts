import { withoutLiteralTexts } from './literal-texts.pure.ts';
import type { BannedText, Finding, ProgramNode } from './plugin.types.ts';

const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

interface Ban {
  readonly texts: readonly BannedText[];
  readonly advice: string;
}

function findingsIn(line: string, { texts, advice }: Ban): readonly string[] {
  if (COMMENT_LINE.test(line)) return [];
  return texts.flatMap(({ pattern, what }) => {
    const found = pattern.exec(line)?.[0].trim();
    return found === undefined ? [] : [`'${found}' is ${what} — ${advice}.`];
  });
}

export function bannedTextIn(text: string, program: ProgramNode, ban: Ban): readonly Finding[] {
  if (!ban.texts.some(({ pattern }) => pattern.test(text))) return [];
  return withoutLiteralTexts(text, program)
    .split('\n')
    .flatMap((line, index) => findingsIn(line, ban).map((message) => ({ line: index + 1, message })));
}
