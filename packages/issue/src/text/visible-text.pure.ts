const UNSEEN = String.raw`[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}\u2028\u2029]`;

const EACH_UNSEEN = new RegExp(UNSEEN, 'gu');

const EACH_UNSEEN_INSIDE_LINES = new RegExp(String.raw`(?![\n\t])${UNSEEN}`, 'gu');

const EACH_UNSEEN_THAT_IS_NO_SPACE = new RegExp(String.raw`(?!\s)${UNSEEN}`, 'gu');

const EACH_GAP = new RegExp(String.raw`(?:\s|${UNSEEN})+`, 'gu');

const UNSEEN_IN_A_LINE_OF_CODE = new RegExp(String.raw`(?!\t)${UNSEEN}|[^\S \t]`, 'u');

export const collapsed = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const visibleText = (text: string): string => collapsed(text.replace(EACH_UNSEEN_THAT_IS_NO_SPACE, ''));

export const inOneLine = (text: string): string => text.replace(EACH_GAP, ' ').trim();

export const withSpacesForUnseen = (text: string): string => text.replace(EACH_UNSEEN, ' ');

export const linesWithoutUnseen = (text: string): string =>
  text.replace(/\r\n?/g, '\n').replace(EACH_UNSEEN_INSIDE_LINES, '');

export const withMarksForUnseen = (text: string, mark: string): string =>
  text.replace(/\r\n?/g, '\n').replace(EACH_UNSEEN_INSIDE_LINES, mark);

const nameOf = (character: string): string =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;

export function unseenInCode(code: string): string | undefined {
  const lines = code.split('\n').map((line) => UNSEEN_IN_A_LINE_OF_CODE.exec(line)?.[0]);
  const index = lines.findIndex((character) => character !== undefined);
  if (index === -1) return undefined;
  return `line ${index + 1} holds the character ${nameOf(lines[index] ?? '')}, which nobody sees`;
}
