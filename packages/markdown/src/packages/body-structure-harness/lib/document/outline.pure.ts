import { Lexer, Tokenizer, type Token, type Tokens } from 'marked';

import type { BlockKind, OutlineSection } from './document.types.ts';

const LOOSE_OPENINGS = [
  ['#{1,6})(?=\\s|$)', '#{1,6})(?=[ \\t\\n]|$)'],
  ['#{1,6}(?:\\s|$)', '#{1,6}(?:[ \\t\\n]|$)'],
] as const;

function strictOpening(rule: RegExp): RegExp {
  const source = LOOSE_OPENINGS.reduce((written, [loose, strict]) => written.replaceAll(loose, strict), rule.source);
  return new RegExp(source, rule.flags);
}

function headingBegin(indent: number): RegExp {
  return new RegExp(`^ {0,${Math.min(3, Math.max(0, indent - 1))}}#{1,6}(?:[ \\t]|$)`);
}

function strictLexer(): Lexer {
  const tokenizer = new Tokenizer();
  const lexer = new Lexer({ gfm: true, pedantic: false, breaks: false, tokenizer });
  const { block, other } = tokenizer.rules;
  const narrowed = Object.fromEntries(Object.entries(block).map(([name, rule]) => [name, strictOpening(rule)]));
  tokenizer.rules = {
    ...tokenizer.rules,
    block: { ...block, ...narrowed },
    other: { ...other, headingBeginRegex: headingBegin },
  };
  return lexer;
}

function isHeading(token: Token): token is Tokens.Heading {
  return token.type === 'heading';
}

function blockKindOf(token: Token): BlockKind | undefined {
  if (token.type === 'paragraph') return 'prose';
  if (token.type === 'list') return (token as Tokens.List).ordered ? 'ordered-list' : 'unordered-list';
  return undefined;
}

export function sectionsOf(body: string): readonly OutlineSection[] {
  const sections: { heading: Tokens.Heading; blocks: BlockKind[] }[] = [];
  for (const token of strictLexer().lex(body)) {
    if (isHeading(token)) {
      sections.push({ heading: token, blocks: [] });
      continue;
    }
    const kind = blockKindOf(token);
    if (kind !== undefined) sections.at(-1)?.blocks.push(kind);
  }
  return sections.map(({ heading, blocks }) => ({ heading: { level: heading.depth, content: heading.text }, blocks }));
}
