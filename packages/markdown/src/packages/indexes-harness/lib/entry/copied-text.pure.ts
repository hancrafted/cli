import type { IndexRefusalCode } from '../../../response-contract/index.ts';
import { holdsMarker } from '../region/markers.pure.ts';
import type { CopiedText, TextFault } from './entry.types.ts';

function hasUnbalancedBracket(text: string): boolean {
  let open = 0;
  for (const [character] of text.replace(/\\./g, '').matchAll(/[[\]]/g)) {
    open += character === '[' ? 1 : -1;
    if (open < 0) return true;
  }
  return open > 0;
}

const BREAKS_THE_LIST: readonly { readonly refusal: IndexRefusalCode; readonly in: (text: string) => boolean }[] = [
  { refusal: 'INDEXES__TEXT_LINE_BREAK', in: (text) => /[\r\n]/.test(text) },
  { refusal: 'INDEXES__TEXT_BRACKET', in: hasUnbalancedBracket },
  { refusal: 'INDEXES__TEXT_MARKER', in: holdsMarker },
];

const TRAILING_LINE_BREAKS = /[\r\n]+$/;

export function faultOf(refusal: IndexRefusalCode, field: string | undefined): TextFault {
  return field === undefined ? { refusal } : { refusal, field };
}

export function copiedText(field: string | undefined, text: string): CopiedText {
  const faults = BREAKS_THE_LIST.filter((fault) => fault.in(text)).map(({ refusal }) => faultOf(refusal, field));
  return { text, faults };
}

export function copiedField(data: Readonly<Record<string, unknown>>, field: string): CopiedText {
  const value = Object.hasOwn(data, field) ? data[field] : undefined;
  if (value === undefined || value === null) return { text: undefined, faults: [] };
  if (typeof value !== 'string') return { text: undefined, faults: [faultOf('INDEXES__TEXT_UNUSABLE', field)] };
  const text = value.replace(TRAILING_LINE_BREAKS, '');
  return text.trim() === '' ? { text: undefined, faults: [] } : copiedText(field, text);
}
