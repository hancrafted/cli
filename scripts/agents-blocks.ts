import { parse } from 'yaml';

export interface Block {
  readonly name: string;
  readonly lines: readonly string[];
}

export const SUBAGENT_PARTS = ['visions', 'principles'];

const startOf = (name: string): string => `<!-- ${name}:start -->`;
const endOf = (name: string): string => `<!-- ${name}:end -->`;

function placeOf(text: string, name: string): { from: number; to: number } {
  const [before, ...rest] = text.split(startOf(name));
  const [inside, ...after] = rest.join(startOf(name)).split(endOf(name));
  if (rest.length !== 1 || after.length !== 1)
    throw new Error(`needs one ${startOf(name)} line and one ${endOf(name)} line below it`);
  const from = before.length + startOf(name).length;
  return { from, to: from + inside.length };
}

export function textIn(text: string, name: string): string {
  const { from, to } = placeOf(text, name);
  return text.slice(from, to).trim();
}

const linesIn = (text: string, name: string): string[] =>
  textIn(text, name)
    .split('\n')
    .filter((line) => line.trim() !== '');

export function withBlock(text: string, { name, lines }: Block): string {
  const { from, to } = placeOf(text, name);
  return `${text.slice(0, from)}\n\n${lines.map((line) => `${line}\n`).join('')}\n${text.slice(to)}`;
}

export function describeDrift(text: string, block: Block): string[] {
  const current = linesIn(text, block.name);
  return [
    ...block.lines.filter((line) => line.trim() !== '' && !current.includes(line)).map((line) => `is missing: ${line}`),
    ...current.filter((line) => !block.lines.includes(line)).map((line) => `is out of date: ${line}`),
  ];
}

function fieldOf(frontmatter: unknown, field: string): string {
  const value: unknown =
    typeof frontmatter === 'object' && frontmatter !== null ? Reflect.get(frontmatter, field) : undefined;
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`has no "${field}" in its frontmatter`);
  if (/[\r\n]|<!--/.test(value)) throw new Error(`has a "${field}" that does not fit on one line of a list`);
  return value;
}

const frontmatterOf = (text: string): unknown => parse(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '');

export function skillLine(path: string, text: string): string {
  const frontmatter = frontmatterOf(text);
  const name = fieldOf(frontmatter, 'name');
  if (!path.endsWith(`/${name}/SKILL.md`)) throw new Error(`has the "name" ${name}, which is not its folder`);
  return `- \`${name}\` - ${fieldOf(frontmatter, 'description')}`;
}

export function indexLine(path: string, text: string): string {
  const frontmatter = frontmatterOf(text);
  const title = fieldOf(frontmatter, 'title');
  if (/[[\]]/.test(title)) throw new Error('has a "title" with a square bracket, which breaks its link');
  return `- [${title}](${path}) - ${fieldOf(frontmatter, 'description')}`;
}

export function adrLine(path: string, text: string): string {
  const id = fieldOf(frontmatterOf(text), 'id');
  return indexLine(path.replace('.archgate/', ''), text).replace('- [', `- [${id} `);
}
