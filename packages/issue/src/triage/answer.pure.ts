import type { ReadAnswer } from './answer.types.ts';

const START_OF_AN_OBJECT = /^\{\s*["}]/;

function endOfText(output: string, start: number): number {
  let index = start + 1;
  while (index < output.length && output.charAt(index) !== '"') index += output.charAt(index) === '\\' ? 2 : 1;
  return index;
}

function endOfBraces(output: string, start: number): number | undefined {
  let depth = 0;
  for (let index = start; index < output.length; index += 1) {
    const character = output.charAt(index);
    if (character === '"') index = endOfText(output, index);
    else if (character === '{') depth += 1;
    else if (character === '}') depth -= 1;
    if (depth === 0) return index + 1;
  }
  return undefined;
}

function objectIn(text: string): object | undefined {
  try {
    return JSON.parse(text) as object;
  } catch {
    return undefined;
  }
}

export function readAnswer(output: string): ReadAnswer {
  let last = '';
  let start = output.indexOf('{');
  while (start !== -1) {
    const end = endOfBraces(output, start);
    const braces = output.slice(start, end);
    if (START_OF_AN_OBJECT.test(braces)) last = braces;
    if (end === undefined) return { object: objectIn(last), unclosed: true };
    start = output.indexOf('{', end);
  }
  return { object: objectIn(last), unclosed: false };
}
