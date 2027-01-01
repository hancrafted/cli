const TEXT_OR_COMMENT =
  /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`)|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
const TEXT_OR_LAST_COMMA = /("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g;

const keepText = (_found: string, text: string | undefined): string => text ?? '';

export const withoutComments = (text: string): string => text.replace(TEXT_OR_COMMENT, keepText);

export const parseJsonc = (text: string): unknown =>
  JSON.parse(withoutComments(text).replace(TEXT_OR_LAST_COMMA, keepText));
