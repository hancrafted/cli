import { printable } from '../command/printable.pure.ts';
import type { Finding, ScriptResult } from './finding.types.ts';

const printableLines = (text: string): string => text.split('\n').map(printable).join('\n');

const value = (_key: string, each: unknown): unknown => (typeof each === 'string' ? printableLines(each) : each);

export const printableFinding = (finding: Finding): Finding => JSON.parse(JSON.stringify(finding, value)) as Finding;

const indented = (text: string): readonly string[] =>
  text
    .trimEnd()
    .split('\n')
    .map((line) => `    ${printable(line)}`);

function resultLines<Result extends string>(name: string, script: string | undefined, of: ScriptResult<Result>) {
  if (script === undefined) return [];
  const code = of.exitCode === undefined || of.exitCode === null ? '' : `, exit code ${of.exitCode}`;
  return [
    `  ${name}: ${of.result}${code}`,
    ...of.reasons.map((reason) => `  ${name} is not usable: ${printable(reason)}`),
    `  ${name} script:`,
    ...indented(script),
    ...(of.output === undefined || of.output.trim() === '' ? [] : [`  ${name} output:`, ...indented(of.output)]),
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
