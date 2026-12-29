import type { Found, Scan } from './answer.types.ts';

const OUTSIDE: Scan = { depth: 0, inText: false, escaped: false };

const DEPTH_CHANGES: Readonly<Record<string, number>> = { '{': 1, '}': -1 };

function afterCharacter(scan: Scan, character: string): Scan {
  if (scan.escaped) return { ...scan, escaped: false };
  if (scan.inText) return { ...scan, escaped: character === '\\', inText: character !== '"' };
  if (character === '"') return { ...scan, inText: true };
  return { ...scan, depth: scan.depth + (DEPTH_CHANGES[character] ?? 0) };
}

function endOfBraces(text: string, start: number): number | undefined {
  let scan = OUTSIDE;
  for (let index = start; index < text.length; index += 1) {
    scan = afterCharacter(scan, text.charAt(index));
    if (scan.depth === 0) return index + 1;
  }
  return undefined;
}

function objectAt(text: string, start: number): Found | undefined {
  const end = endOfBraces(text, start);
  if (end === undefined) return undefined;
  try {
    return { value: JSON.parse(text.slice(start, end)) as object, end };
  } catch {
    return undefined;
  }
}

export function lastJsonObject(output: string): object | undefined {
  let last: object | undefined;
  let start = output.indexOf('{');
  while (start !== -1) {
    const found = objectAt(output, start);
    last = found?.value ?? last;
    start = output.indexOf('{', found?.end ?? start + 1);
  }
  return last;
}
