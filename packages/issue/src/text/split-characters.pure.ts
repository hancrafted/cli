export const HEX = '[0-9a-f]';

export const UNSEEN = String.raw`\u0000?`;

export const UNSEEN_OR_SPACES = String.raw`[ \u0000]*`;

export const inOrder = (parts: readonly string[], between: string): string => parts.join(between);

export const times = (count: number, part: string): readonly string[] => Array.from({ length: count }, () => part);

export const oneOf = (parts: readonly string[]): string => `(?:${parts.join('|')})`;

export const eachMatch = (source: string): RegExp => new RegExp(source, 'giu');

export const withoutUnseen = (text: string): string => text.replaceAll('\u0000', '');

const EACH_ROW_OF_MARKS = eachMatch(String.raw`\u0000+`);

export const withOneMarkInARow = (text: string): string => text.replace(EACH_ROW_OF_MARKS, '\u0000');
