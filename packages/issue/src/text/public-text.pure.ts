import type { MachineNames } from '@hancrafted/kernel';
import { collapsed, withMarksForUnseen } from './visible-text.pure.ts';
import { withoutIdentifiers } from './without-identifiers.pure.ts';
import { withoutNames } from './without-names.pure.ts';

interface Published {
  readonly names: MachineNames;
  readonly as: 'line' | 'lines';
  readonly most: number;
}

const MARK = '\u0000';

const BYTE_ORDER_MARK = '\uFEFF';

const ESCAPE_SEQUENCES = [
  String.raw`(?:\u001B\[|\u009B)[0-?]*[ -/]*[@-~]`,
  String.raw`(?:\u001B\]|\u009D)[^\u0007\u001B\u009C\n]*(?:\u0007|\u001B\\|\u009C)?`,
  String.raw`\u001B[ -/]+[0-~]`,
];

const COLOURS_AFTER_A_SPACE_FOR_THE_ESCAPE = String.raw` \[(?:[0-9;]+m(?!\p{L}*\])|m(?![\p{L}\]]))`;

const EACH_COLOUR = new RegExp([...ESCAPE_SEQUENCES, COLOURS_AFTER_A_SPACE_FOR_THE_ESCAPE].join('|'), 'gu');

const ESCAPE_IN_JSON = /(\\[nrt])/;

const withoutNamesAfterEscapes = (text: string, names: MachineNames): string =>
  text
    .split(ESCAPE_IN_JSON)
    .map((part) => withoutNames(part, names))
    .join('');

function open(text: string, { names, as }: Published): string {
  const plain = text.replace(EACH_COLOUR, MARK).replaceAll(BYTE_ORDER_MARK, MARK);
  const marked = withMarksForUnseen(as === 'line' ? collapsed(plain) : plain, MARK);
  const named = withoutNamesAfterEscapes(withoutNames(marked, names), names);
  const clean = withoutIdentifiers(named).replaceAll(MARK, '');
  return as === 'line' ? collapsed(clean) : clean.trimEnd();
}

export function publicText(text: string, published: Published): string {
  const { as, most } = published;
  const whole = open(text, published);
  if (whole.length <= most) return whole;
  return as === 'line' ? `${whole.slice(0, most)}…` : `…${whole.slice(whole.length - most)}`;
}
