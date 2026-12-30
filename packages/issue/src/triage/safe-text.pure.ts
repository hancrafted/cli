import type { MachineNames } from '@hancrafted/kernel';
import { publicText } from '../text/public-text.pure.ts';
import { inOneLine } from '../text/visible-text.pure.ts';

const LONGEST = 1000;

const BACKTICKS = /`+/g;

function span(shown: string): string {
  const longest = Math.max(0, ...(shown.match(BACKTICKS) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${shown} ${fence}`;
}

export const codeSpan = (word: string): string => span(inOneLine(word));

export const publicSpan = (text: string, names: MachineNames, most: number = LONGEST): string =>
  span(publicText(text, { names, as: 'line', most }));
