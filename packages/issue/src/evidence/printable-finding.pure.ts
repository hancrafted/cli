import { printable } from '../command/printable.pure.ts';
import { linesWithoutUnseen } from '../text/visible-text.pure.ts';
import type { Finding, ScriptResult } from './finding.types.ts';

const value = (_key: string, each: unknown): unknown => (typeof each === 'string' ? linesWithoutUnseen(each) : each);

export const printableFinding = (finding: Finding): Finding => JSON.parse(JSON.stringify(finding, value)) as Finding;

const indented = (text: string): readonly string[] =>
  linesWithoutUnseen(text)
    .trimEnd()
    .split('\n')
    .map((line) => `    ${line}`);

function resultLines<Result extends string>(name: string, script: string | undefined, of: ScriptResult<Result>) {
  if (script === undefined) return [];
  const { exitCode, output } = 'output' in of ? of : { exitCode: undefined, output: '' };
  const code = exitCode === undefined ? '' : `, exit code ${exitCode}`;
  return [
    `  ${name}: ${of.result}${code}`,
    ...of.reasons.map((reason) => `  ${name} is not usable: ${printable(reason)}`),
    `  ${name} script:`,
    ...indented(script),
    ...(output.trim() === '' ? [] : [`  ${name} output:`, ...indented(output)]),
  ];
}

function offeredLines({ evidence, check, gone }: Finding): readonly string[] {
  const { check: offered, wanted, contradiction, revert } = evidence;
  const checkLines =
    'none' in offered
      ? [`  check: none, ${printable(offered.none)}`]
      : [...resultLines('check', offered.script, check), `  check covers: ${printable(offered.covers)}`];
  return [
    ...checkLines,
    ...(evidence.gone === undefined ? [] : [`  gone quote: "${printable(evidence.gone.quote)}"`]),
    ...resultLines('gone', evidence.gone?.script, gone),
    ...(wanted === undefined ? [] : [`  wanted: "${printable(wanted.quote)}" (${printable(wanted.source)})`]),
    ...(contradiction === undefined
      ? []
      : [
          `  contradicts: "${printable(contradiction.quote)}" (${printable(contradiction.path)})`,
          `  contradiction: ${printable(contradiction.reason)}`,
        ]),
    `  easy to revert: ${revert.easy ? 'yes' : 'no'}, ${printable(revert.reason)}`,
  ];
}

export const findingLines = (finding: Finding): readonly string[] => [
  `Proposed state: ${printable(finding.state)} (${finding.conclusion})`,
  ...finding.unmet.map((unmet) => `  not ready: ${unmet}`),
  ...offeredLines(finding),
  '',
];
