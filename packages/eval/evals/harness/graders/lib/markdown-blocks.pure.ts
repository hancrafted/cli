import { lexer, type Token, type Tokens } from 'marked';

const INLINE_MARKS = /[*_`~]/g;

const plain = (text: string): string => text.replace(INLINE_MARKS, '').replace(/\s+/g, ' ').trim();

const textOf = (token: Token): string => ('text' in token && typeof token.text === 'string' ? token.text : '');

const rowText = (cells: readonly Tokens.TableCell[]): string => cells.map((cell) => cell.text).join(' | ');

const nestsBlocks = (token: Token): boolean => token.type === 'list' || token.type === 'table';

function itemBlocks(item: Tokens.ListItem, lineage: string): string[] {
  const own = item.tokens.filter((token) => !nestsBlocks(token)).map(textOf);
  const block = [lineage, ...own].join(' ');
  return [block, ...item.tokens.filter(nestsBlocks).flatMap((token) => blocksOf(token, block))];
}

function blocksOf(token: Token, lineage: string): string[] {
  if (token.type === 'list') return (token as Tokens.List).items.flatMap((item) => itemBlocks(item, lineage));
  if (token.type === 'table') {
    const { header, rows } = token as Tokens.Table;
    return [header, ...rows].map((cells) => `${lineage} ${rowText(cells)}`);
  }
  if (token.type === 'blockquote')
    return (token as Tokens.Blockquote).tokens.flatMap((inner) => blocksOf(inner, lineage));
  return [textOf(token)];
}

export const markdownBlocks = (text: string): string[] =>
  lexer(text)
    .flatMap((token) => blocksOf(token, ''))
    .map(plain)
    .filter((block) => block !== '');
