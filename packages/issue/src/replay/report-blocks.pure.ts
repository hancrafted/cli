import { printable } from '../command/printable.pure.ts';
import { codeBlock, scriptBlock } from '../evidence/code-block.pure.ts';
import { codeSpan } from '../triage/safe-text.pure.ts';
import type { StoredRun } from './bars.types.ts';
import type { Graded } from './replay-result.types.ts';

const MOST_OUTPUT_CHARACTERS = 4000;

export const linkOf = ({ planned }: Pick<StoredRun, 'planned'>): string => {
  const { id, case: each } = planned;
  return `[${printable(id)}](${printable(each.source.url)})`;
};

export function resultLines(side: string, { result, exitCode, output, reasons }: Graded): readonly string[] {
  const code = exitCode === undefined || exitCode === null ? '' : `, exit code ${exitCode}`;
  const why = reasons.length === 0 ? '' : `: ${reasons.map((reason) => codeSpan(reason)).join(', ')}`;
  const printed = output ?? '';
  return [
    `On the ${side} code: ${result}${code}${why}`,
    ...(printed.trim() === '' ? [] : ['', ...codeBlock(printed, MOST_OUTPUT_CHARACTERS), '']),
  ];
}

export const scriptLines = (script: string, about: string): readonly string[] => [
  about,
  '',
  ...scriptBlock(script),
  '',
];
