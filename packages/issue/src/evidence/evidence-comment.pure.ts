import type { Longest } from '../triage/comment.types.ts';
import { codeSpan } from '../triage/safe-text.pure.ts';
import { shortCommit } from './short-commit.pure.ts';
import { codeBlock, scriptBlock } from './code-block.pure.ts';
import { TICKET_SOURCE } from './cited-paths.pure.ts';
import type { ScriptResult } from './finding.types.ts';
import type { MovePlan, Offered } from './move.types.ts';

const HAND_BACK =
  'When you build this ticket and the check still fails after three attempts, hand the ticket back: a check can be wrong.';

const PRIVATE = "The scripts, their output and the texts of the agent are in the record on the Maintainer's machine.";

const TOO_LONG = 'too long to show, see the record';

const commitLine = ({ finding: { commit }, repository }: Offered): string =>
  `commit: [${shortCommit(commit)}](https://github.com/${repository}/commit/${commit})`;

const moveLine = (move: MovePlan): string =>
  move.kind === 'move'
    ? `Triage moves this ticket to ${codeSpan(move.to)}.`
    : `Triage proposes ${codeSpan(move.to)} and leaves the state as it is: ${move.why.map((why) => codeSpan(why)).join(', ')}.`;

function resultLines<Result extends string>(
  name: string,
  of: ScriptResult<Result>,
  { publishable }: Offered,
): readonly string[] {
  const code = of.exitCode === undefined || of.exitCode === null ? '' : `, exit code ${of.exitCode}`;
  const reasons = publishable ? of.reasons.map((reason) => `- ${codeSpan(reason)}`) : [];
  return [`${name}: ${codeSpan(of.result)}${code}`, ...reasons];
}

function outputLines(output: string | undefined, longest: number): readonly string[] {
  if (output === undefined || output.trim() === '') return [];
  return longest === 0 ? [`output: ${TOO_LONG}`] : ['output:', ...codeBlock(output, longest)];
}

const scriptLines = (script: string, output: string | undefined, { scripts, output: most }: Longest) => [
  ...(scripts ? scriptBlock(script) : [`script: ${TOO_LONG}`]),
  ...outputLines(output, most),
];

function checkLines(offered: Offered, longest: Longest): readonly string[] {
  const { finding, publishable } = offered;
  const { check } = finding.evidence;
  if ('none' in check) return ['check: none', ...(publishable ? [`- ${codeSpan(check.none)}`] : [])];
  const result = resultLines('check', finding.check, offered);
  if (!publishable) return result;
  return [...result, `covers: ${codeSpan(check.covers)}`, ...scriptLines(check.script, finding.check.output, longest)];
}

function goneLines(offered: Offered, longest: Longest): readonly string[] {
  const { finding, publishable } = offered;
  const { gone } = finding.evidence;
  if (gone === undefined) return [];
  return [
    ...resultLines('gone', finding.gone, offered),
    `- the ticket names: ${codeSpan(gone.quote, longest.quote)}`,
    ...(publishable ? scriptLines(gone.script, finding.gone.output, longest) : []),
  ];
}

function quoteLines({ finding, publishable }: Offered, { quote }: Longest): readonly string[] {
  const { wanted, contradiction, revert } = finding.evidence;
  const cited = (name: string, text: string, source: string): readonly string[] => {
    if (source === TICKET_SOURCE) return [`${name}: ${codeSpan(text, quote)} (ticket)`];
    return publishable ? [`${name}: ${codeSpan(text, quote)} (${codeSpan(source)})`] : [];
  };
  return [
    ...(wanted === undefined ? [] : cited('wanted', wanted.quote, wanted.source)),
    ...(contradiction === undefined ? [] : cited('contradicts', contradiction.quote, contradiction.path)),
    ...(contradiction !== undefined && publishable ? [`- ${codeSpan(contradiction.reason)}`] : []),
    `easy to revert: ${revert.easy ? 'yes' : 'no'}`,
    ...(publishable ? [`- ${codeSpan(revert.reason)}`] : []),
  ];
}

export function evidenceBlock(offered: Offered, longest: Longest): string {
  const { finding, move, publishable } = offered;
  const lines = [
    moveLine(move),
    ...finding.unmet.map((unmet) => `- not ready: ${unmet}`),
    '',
    commitLine(offered),
    ...checkLines(offered, longest),
    ...goneLines(offered, longest),
    '',
    ...quoteLines(offered, longest),
    ...(publishable ? [] : ['', PRIVATE]),
    ...(finding.conclusion === 'ready' ? ['', HAND_BACK] : []),
  ];
  return lines.map((line) => (line === '' ? '>' : `> ${line}`)).join('\n');
}
