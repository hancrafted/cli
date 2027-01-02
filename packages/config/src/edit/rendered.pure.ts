import type { EditedKey, EditedValue } from '@hancrafted/kernel';
import { parse } from 'yaml';

const PLAIN = /^[A-Za-z][\w./-]*$/;
const SINGLE_QUOTED = /^[^'\p{C}\p{Zl}\p{Zp}]*$/u;

export function renderedText(text: string, quotedLike = ''): string {
  if (quotedLike.startsWith('"') || !SINGLE_QUOTED.test(text)) return JSON.stringify(text);
  const isPlain = !quotedLike.startsWith("'") && PLAIN.test(text) && parse(text) === text;
  return isPlain ? text : `'${text}'`;
}

export function renderedValue(value: EditedValue, quotedLike = ''): string {
  if (value === false) return 'false';
  return typeof value === 'string'
    ? renderedText(value, quotedLike)
    : `[${value.map((item) => renderedText(item)).join(', ')}]`;
}

export function blockEntry(
  [name, ...below]: EditedKey,
  value: EditedValue,
  line: { indent: string; lineBreak: string },
) {
  const [next, ...rest] = below;
  const start = `${line.indent}${renderedText(name)}:`;
  if (next === undefined) return `${start} ${renderedValue(value)}`;
  const nested: string = blockEntry([next, ...rest], value, { ...line, indent: `${line.indent}  ` });
  return `${start}${line.lineBreak}${nested}`;
}

export function flowEntry([name, ...below]: EditedKey, value: EditedValue): string {
  const [next, ...rest] = below;
  const held: string = next === undefined ? renderedValue(value) : `{ ${flowEntry([next, ...rest], value)} }`;
  return `${renderedText(name)}: ${held}`;
}
