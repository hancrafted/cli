import type { MachineNames } from '@hancrafted/kernel';
import { publicText } from '../text/public-text.pure.ts';

const BACKTICKS = /`+/g;

const SHORTEST_FENCE = 3;

function fenced(shown: string): readonly string[] {
  const longest = Math.max(0, ...(shown.match(BACKTICKS) ?? []).map((run) => run.length));
  const fence = '`'.repeat(Math.max(SHORTEST_FENCE, longest + 1));
  return [fence, ...shown.split('\n'), fence];
}

export const codeBlock = (text: string, names: MachineNames, most: number = Infinity): readonly string[] =>
  fenced(publicText(text, { names, as: 'lines', most }));
