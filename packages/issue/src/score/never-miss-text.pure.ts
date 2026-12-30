import { printable } from '../command/printable.pure.ts';
import { tableCell } from '../text/table-cell.pure.ts';
import { caughtOf } from './never-miss.pure.ts';
import type { Caught, Removed, Wrong } from './never-miss.types.ts';
import { isJudged } from './tally.pure.ts';
import type { Scored } from './tally.types.ts';

const HEADER = [
  '| field | scorer | caught before corrections | caught after corrections | missed before | missed after | false alarms before | false alarms after | zero misses |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
];

function verdict(judged: boolean, { after, met, notRun }: Caught): string {
  if (notRun.length > 0) return `not run: ${notRun.join(', ')}`;
  if (after.outOf === 0) return 'nothing to catch';
  if (!judged) return 'not judged';
  return met ? 'yes' : 'no';
}

const nameOf = ({ field, value }: Caught): string => `${field} (${value})`;

function lineOf(judged: boolean, caught: Caught): string {
  const { scorer, before, after } = caught;
  const cells = [
    nameOf(caught),
    scorer,
    ...[before, after].map((counted) => `${counted.caught} of ${counted.outOf}`),
    ...[before, after].map(({ missed }) => `${missed.length}`),
    ...[before, after].map(({ falseAlarms }) => `${falseAlarms.length}`),
    verdict(judged, caught),
  ];
  return `| ${cells.map(tableCell).join(' | ')} |`;
}

function detail({ reason, quote, problem }: Wrong, scorer: Caught['scorer']): string {
  if (scorer === 'keyword rule') return 'Keyword rule.';
  if (problem !== undefined) return '';
  return `Reason: ${reason}; quote: "${quote}"`;
}

function said({ scorer }: Caught, wrong: Wrong): string {
  const { expected, named, problem } = wrong;
  const was = problem === undefined ? `named ${named.join(', ') || 'nothing'}.` : `not triaged: ${problem}`;
  return `expected ${expected.join(', ') || 'nothing'}, ${was} ${detail(wrong, scorer)}`.trimEnd();
}

const wrongLine = (caught: Caught, kind: 'missed' | 'false alarm', wrong: Wrong): string =>
  printable(`- ${wrong.id} ${nameOf(caught)}: ${kind}, ${said(caught, wrong)}`);

const removedLine = (caught: Caught, { correction: { by, reason }, ...wrong }: Removed): string =>
  printable(
    `- ${wrong.id} ${nameOf(caught)}: miss removed by a correction of ${by}: ${reason}; ${said(caught, wrong)}`,
  );

export function neverMissLines(scored: Scored): readonly string[] {
  const all = caughtOf(scored);
  if (all.length === 0) return [];
  const judged = isJudged(scored);
  return [
    ...HEADER,
    ...all.map((each) => lineOf(judged, each)),
    '',
    ...all.flatMap((each) => [
      ...each.after.missed.map((wrong) => wrongLine(each, 'missed', wrong)),
      ...each.removed.map((wrong) => removedLine(each, wrong)),
      ...each.after.falseAlarms.map((wrong) => wrongLine(each, 'false alarm', wrong)),
    ]),
  ];
}
