import { printable } from '../command/printable.pure.ts';
import type { ChangedAnswer, Comparison, Coverage, RuleChange, Seen, Shift } from './compare.types.ts';

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

const named = (values: readonly string[]): string => values.join(', ') || 'nothing';

const NOTES: Readonly<Record<ChangedAnswer['text'], string>> = {
  same: '',
  differs: ' (the agent read another text)',
  unknown: '',
};

const changeLines = ({ id, field, from, to, fromReason, toReason, text }: ChangedAnswer): readonly string[] => [
  `- ${id} ${field}: ${named(from)} -> ${named(to)}${NOTES[text]}`,
  `  before: ${fromReason}`,
  `  after: ${toReason}`,
];

const ruleLines = ({ field, added, removed, moved }: RuleChange): readonly string[] => [
  ...removed.map((rule) => `- ${field}, removed: ${rule}`),
  ...added.map((rule) => `- ${field}, added: ${rule}`),
  ...moved.map(({ rule, from, to }) => `- ${field}, moved from ${from} to ${to}: ${rule}`),
];

function seenText(seen: Seen): string {
  if ('absent' in seen) return seen.absent;
  if ('problem' in seen) return `not triaged: ${seen.problem}`;
  return Object.entries(seen.values)
    .map(([field, values]) => `${field} ${named(values)}`)
    .join(', ');
}

const shiftLines = (shifts: readonly Shift[]): readonly string[] =>
  shifts.map(({ id, before, after }) => `- ${id}: ${seenText(before)} -> ${seenText(after)}`);

function coverageLines(name: string, { notSelected, withoutAnswer }: Coverage): readonly string[] {
  const unanswered =
    withoutAnswer.length === 0 ? [] : [`${name} is incomplete: no answer for ${withoutAnswer.join(', ')}.`];
  if (notSelected === 'not stored') return [`${name} does not store whether --only left out a ticket.`, ...unanswered];
  if (notSelected.length === 0) return unanswered;
  return [`${name} is partial: --only left out ${notSelected.join(', ')}.`, ...unanswered];
}

function whyNoVariation({ basis, changed, coverage }: Comparison): string | undefined {
  if (coverage.first.standIn && coverage.second.standIn) {
    return "A stand-in answered in both results, so no change is the agent's own variation.";
  }
  const differs = Object.entries(basis).some(([name, sameness]) => name !== 'set' && sameness === 'differs');
  if (changed.length === 0 || differs) return undefined;
  const unnamed = (['model', 'effort'] as const).filter((name) => basis[name] === 'unknown');
  if (unnamed.length > 0) {
    return `No change is called variation, because the runs do not name their ${unnamed.join(' and ')}.`;
  }
  const untold = changed.some(({ text }) => text === 'unknown');
  return untold ? 'No change is called variation, because a result does not store what the agent read.' : undefined;
}

function variationText(comparison: Comparison): string | undefined {
  const { variation } = comparison;
  if (variation === 0) return whyNoVariation(comparison);
  const [count, they] =
    variation === 1 ? ['1 changed decision', 'it is'] : [`${variation} changed decisions`, 'they are'];
  return `Nothing that the agent read or ran differs for ${count}, so ${they} the agent's own variation.`;
}

function headLines(comparison: Comparison): readonly string[] {
  const { basis, coverage } = comparison;
  const missing = [
    ...coverageLines('The first result', coverage.first),
    ...coverageLines('The second result', coverage.second),
  ];
  const variation = variationText(comparison);
  return [
    '# Comparison of two results',
    '',
    ...Object.entries(basis).map(([name, sameness]) => `- ${name}: ${sameness}`),
    ...(missing.length === 0 ? [] : ['', ...missing]),
    ...(variation === undefined ? [] : ['', variation]),
  ];
}

const idLines = (ids: readonly string[]): readonly string[] => ids.map((id) => `- ${id}`);

export function compareText(comparison: Comparison): string {
  const { changed, unchanged, rules } = comparison;
  const lines = [
    ...headLines(comparison),
    ...section('Rules', rules === 'not stored' ? ['A result does not store its rules.'] : rules.flatMap(ruleLines)),
    '',
    `Changed decisions: ${changed.length}. Tickets without a change: ${unchanged}.`,
    ...section('Not triaged in the second result only', shiftLines(comparison.failedInSecond)),
    ...section('Disappeared', shiftLines(comparison.disappeared)),
    ...section('In neither result', idLines(comparison.inNeither)),
    ...section('Not triaged in both results', shiftLines(comparison.failedInBoth)),
    ...section('Changed', changed.flatMap(changeLines)),
    ...section('The agent read another text', idLines(comparison.otherText)),
    ...section('Appeared', shiftLines(comparison.appeared)),
    ...section('Left out', shiftLines(comparison.leftOut)),
    ...section('Not triaged in the first result only', shiftLines(comparison.failedInFirst)),
    '',
  ];
  return lines.map(printable).join('\n');
}
