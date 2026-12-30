import type { MachineNames } from '@hancrafted/kernel';
import { printable } from '../command/printable.pure.ts';
import { codeBlock } from '../evidence/code-block.pure.ts';
import { publicSpan } from '../triage/safe-text.pure.ts';
import type { StoredRun } from './bars.types.ts';
import type { Graded } from './replay-result.types.ts';

const MOST_OUTPUT_CHARACTERS = 4000;

export const linkOf = ({ planned }: Pick<StoredRun, 'planned'>): string => {
  const { id, case: each } = planned;
  return `[${printable(id)}](${printable(each.source.url)})`;
};

export function resultLines(side: string, graded: Graded, names: MachineNames): readonly string[] {
  if (graded.result === 'unusable' || graded.result === 'not graded') {
    const why = graded.publicReasons.map((reason) => publicSpan(reason, names)).join(', ');
    return [`On the ${side} code: ${graded.result}${why === '' ? '' : `: ${why}`}`];
  }
  const { result, exitCode, output } = graded;
  const printed = output.trim() === '' ? [] : ['', ...codeBlock(output, names, MOST_OUTPUT_CHARACTERS), ''];
  return [`On the ${side} code: ${result}, exit code ${exitCode}`, ...printed];
}

export const scriptLines = (script: string, about: string, names: MachineNames): readonly string[] => [
  about,
  '',
  ...codeBlock(script, names),
  '',
];
