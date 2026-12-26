import { holdsMarker } from '../region/markers.pure.ts';
import type { CopiedText } from './entry.types.ts';

function hasUnbalancedBracket(text: string): boolean {
  let open = 0;
  for (const [character] of text.replace(/\\./g, '').matchAll(/[[\]]/g)) {
    open += character === '[' ? 1 : -1;
    if (open < 0) return true;
  }
  return open > 0;
}

const BREAKS_THE_LIST: readonly { readonly what: string; readonly in: (text: string) => boolean }[] = [
  { what: 'a line break', in: (text) => /[\r\n]/.test(text) },
  { what: 'an unbalanced bracket', in: hasUnbalancedBracket },
  { what: 'an index marker', in: holdsMarker },
];

export function copiedText(label: string, text: string): CopiedText {
  const causes = BREAKS_THE_LIST.filter((fault) => fault.in(text)).map((fault) => `its ${label} holds ${fault.what}`);
  return { text, causes };
}

export function copiedField(data: Readonly<Record<string, unknown>>, field: string): CopiedText {
  const value = Object.hasOwn(data, field) ? data[field] : undefined;
  if (value === undefined || value === null) return { text: undefined, causes: [] };
  if (typeof value !== 'string') return { text: undefined, causes: [`its ${field} is not text; put it in quotes`] };
  return value.trim() === '' ? { text: undefined, causes: [] } : copiedText(field, value);
}
