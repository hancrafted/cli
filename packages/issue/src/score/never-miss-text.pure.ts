import { printable } from '../command/printable.pure.ts';
import { caughtOf } from './never-miss.pure.ts';
import type { Caught, Wrong } from './never-miss.types.ts';
import { isJudged } from './tally.pure.ts';
import type { Scored } from './tally.types.ts';

function verdict(judged: boolean, { outOf, met }: Caught): string {
  if (outOf === 0) return 'nothing to catch';
  if (!judged) return 'not judged';
  return met ? 'yes' : 'no';
}

function lineOf(judged: boolean, caught: Caught): string {
  const { field, values, scorer, missed, falseAlarms, outOf } = caught;
  const cells = [
    printable(`${field} (${values.join(', ')})`),
    scorer,
    `${caught.caught} of ${outOf}`,
    missed.length,
    falseAlarms.length,
    verdict(judged, caught),
  ];
  return `| ${cells.join(' | ')} |`;
}

function detail({ reason, quote, problem }: Wrong, scorer: Caught['scorer']): string {
  if (scorer === 'keyword rule') return 'Keyword rule.';
  if (problem !== undefined) return '';
  return `Reason: ${reason}; quote: "${quote}"`;
}

function wrongLine({ field, scorer }: Caught, kind: 'missed' | 'false alarm', wrong: Wrong): string {
  const { id, expected, named, problem } = wrong;
  const was =
    problem !== undefined && scorer === 'agent' ? `not triaged: ${problem}` : `named ${named.join(', ') || 'nothing'}.`;
  const line = `- ${id} ${field}: ${kind}, expected ${expected.join(', ') || 'nothing'}, ${was} ${detail(wrong, scorer)}`;
  return printable(line.trimEnd());
}

export function neverMissLines(scored: Scored): readonly string[] {
  const all = caughtOf(scored);
  if (all.length === 0) return [];
  const judged = isJudged(scored);
  return [
    '| field | scorer | caught | missed | false alarms | zero misses |',
    '| --- | --- | --- | --- | --- | --- |',
    ...all.map((each) => lineOf(judged, each)),
    '',
    ...all.flatMap((each) => [
      ...each.missed.map((wrong) => wrongLine(each, 'missed', wrong)),
      ...each.falseAlarms.map((wrong) => wrongLine(each, 'false alarm', wrong)),
    ]),
  ];
}
