import type { ProgramNode, SyntaxNode } from './plugin.types.ts';
import { everyNode } from './syntax.pure.ts';

const NOT_A_LINE_BREAK = /[^\r\n]/g;

const isLiteralText = (node: SyntaxNode): boolean =>
  node.type === 'TemplateElement' ||
  node.type === 'JSXText' ||
  (node.type === 'Literal' && typeof node.value === 'string');

function withoutTexts(text: string, program: ProgramNode, leavesOut: (literal: string) => boolean): string {
  const parts: string[] = [];
  let end = 0;
  for (const { range } of [...everyNode(program)].filter(isLiteralText)) {
    const literal = text.slice(...range);
    if (!leavesOut(literal)) continue;
    parts.push(text.slice(end, range[0]), literal.replace(NOT_A_LINE_BREAK, ' '));
    end = range[1];
  }
  return [...parts, text.slice(end)].join('');
}

export const withoutLiteralTexts = (text: string, program: ProgramNode): string =>
  withoutTexts(text, program, () => true);

export const withoutTextsOfManyLines = (text: string, program: ProgramNode): string =>
  withoutTexts(text, program, (literal) => literal.includes('\n'));
