import type { MachineNames } from '@hancrafted/kernel';
import type { Shown } from '../triage/comment.types.ts';
import { codeSpan, publicSpan } from '../triage/safe-text.pure.ts';
import { shortCommit } from './short-commit.pure.ts';
import { codeBlock } from './code-block.pure.ts';
import { TICKET_SOURCE } from './cited-paths.pure.ts';
import type { ScriptResult } from './finding.types.ts';
import type { MovePlan, OfferedMove } from './move.types.ts';

const HAND_BACK =
  'When you build this ticket and the check still fails after three attempts, hand the ticket back: a check can be wrong.';

const PRIVATE = "The scripts, their output and the texts of the agent are in the record on the Maintainer's machine.";

const TOO_LONG = 'too long to show, see the record';

const commitLine = ({ finding: { commit }, repository }: OfferedMove): string =>
  `commit: [${shortCommit(commit)}](https://github.com/${repository}/commit/${commit})`;

const moveLine = (move: MovePlan, { names }: Shown): string =>
  move.kind === 'move'
    ? `Triage decided to move this ticket to ${codeSpan(move.to)}. The state of the ticket shows whether that was done.`
    : `Triage proposes ${codeSpan(move.to)} and leaves the state as it is: ${move.why.map((why) => publicSpan(why, names)).join(', ')}.`;

function resultLines<Result extends string>(
  name: string,
  of: ScriptResult<Result>,
  names: MachineNames | undefined,
): readonly string[] {
  const code = 'exitCode' in of ? `, exit code ${of.exitCode}` : '';
  const publicReasons = 'publicReasons' in of ? of.publicReasons : [];
  const reasons = names === undefined ? [] : publicReasons.map((reason) => `- ${publicSpan(reason, names)}`);
  return [`${name}: ${codeSpan(of.result)}${code}`, ...reasons];
}

function outputLines<Result>(of: ScriptResult<Result>, { output: most, names }: Shown): readonly string[] {
  const output = 'output' in of ? of.output : '';
  if (output.trim() === '') return [];
  return most === 0 ? [`output: ${TOO_LONG}`] : ['output:', ...codeBlock(output, names, most)];
}

const scriptLines = <Result>(script: string, of: ScriptResult<Result>, shown: Shown) => [
  ...(shown.scripts ? codeBlock(script, shown.names) : [`script: ${TOO_LONG}`]),
  ...outputLines(of, shown),
];

function checkLines(offered: OfferedMove, shown: Shown): readonly string[] {
  const { finding, publishable } = offered;
  const { check } = finding.evidence;
  if ('none' in check) return ['check: none', ...(publishable ? [`- ${publicSpan(check.none, shown.names)}`] : [])];
  const result = resultLines('check', finding.check, publishable ? shown.names : undefined);
  if (!publishable) return result;
  return [
    ...result,
    `covers: ${publicSpan(check.covers, shown.names)}`,
    ...scriptLines(check.script, finding.check, shown),
  ];
}

function goneLines({ finding, publishable }: OfferedMove, shown: Shown): readonly string[] {
  const { gone } = finding.evidence;
  if (gone === undefined) return [];
  return [
    ...resultLines('gone', finding.gone, publishable ? shown.names : undefined),
    `- the ticket names: ${publicSpan(gone.quote, shown.names, shown.quote)}`,
    ...(publishable ? scriptLines(gone.script, finding.gone, shown) : []),
  ];
}

function quoteLines({ finding, publishable }: OfferedMove, { quote, names }: Shown): readonly string[] {
  const { wanted, contradiction, revert } = finding.evidence;
  const cited = (name: string, text: string, source: string): readonly string[] => {
    if (source === TICKET_SOURCE) return [`${name}: ${publicSpan(text, names, quote)} (ticket)`];
    return publishable ? [`${name}: ${publicSpan(text, names, quote)} (${publicSpan(source, names)})`] : [];
  };
  return [
    ...(wanted === undefined ? [] : cited('wanted', wanted.quote, wanted.source)),
    ...(contradiction === undefined ? [] : cited('contradicts', contradiction.quote, contradiction.path)),
    ...(contradiction !== undefined && publishable ? [`- ${publicSpan(contradiction.reason, names)}`] : []),
    `easy to revert: ${revert.easy ? 'yes' : 'no'}`,
    ...(publishable ? [`- ${publicSpan(revert.reason, names)}`] : []),
  ];
}

export function evidenceBlock(offered: OfferedMove, shown: Shown): string {
  const { finding, move, publishable } = offered;
  const lines = [
    moveLine(move, shown),
    ...finding.unmet.map((unmet) => `- not ready: ${unmet}`),
    '',
    commitLine(offered),
    ...checkLines(offered, shown),
    ...goneLines(offered, shown),
    '',
    ...quoteLines(offered, shown),
    ...(publishable ? [] : ['', PRIVATE]),
    ...(finding.conclusion === 'ready' ? ['', HAND_BACK] : []),
  ];
  return lines.map((line) => (line === '' ? '>' : `> ${line}`)).join('\n');
}
