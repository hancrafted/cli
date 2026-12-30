import { printable } from '../command/printable.pure.ts';
import type { Change, Comparison, RuleChange } from './compare.types.ts';

const section = (title: string, lines: readonly string[]): readonly string[] =>
  lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines];

const named = (values: readonly string[]): string => values.join(', ') || 'nothing';

const changeLines = ({ id, field, from, to, fromReason, toReason }: Change): readonly string[] => [
  `- ${id} ${field}: ${named(from)} -> ${named(to)}`,
  `  before: ${fromReason}`,
  `  after: ${toReason}`,
];

const ruleLines = ({ field, added, removed }: RuleChange): readonly string[] => [
  ...removed.map((rule) => `- ${field}, removed: ${rule}`),
  ...added.map((rule) => `- ${field}, added: ${rule}`),
];

function variationLines({ differs, changed }: Comparison): readonly string[] {
  if (changed.length === 0 || Object.values(differs).includes(true)) return [];
  const count = changed.length === 1 ? '1 changed decision' : `${changed.length} changed decisions`;
  return ['', `Nothing differs between the runs, so this is the agent's own variation: ${count}.`];
}

const ticketLines = (ids: readonly string[]): readonly string[] => ids.map((id) => `- ${id}`);

export function compareText(comparison: Comparison): string {
  const { differs, changed, unchanged, rules } = comparison;
  const lines = [
    '# Comparison of two results',
    '',
    ...Object.entries(differs).map(([basis, differ]) => `- ${basis}: ${differ ? 'differs' : 'same'}`),
    ...variationLines(comparison),
    ...section('Rules', rules === 'not stored' ? ['A result does not store its rules.'] : rules.flatMap(ruleLines)),
    '',
    `Changed decisions: ${changed.length}. Tickets without a change: ${unchanged}.`,
    ...section('Changed', changed.flatMap(changeLines)),
    ...section('Appeared', ticketLines(comparison.appeared)),
    ...section('Disappeared', ticketLines(comparison.disappeared)),
    ...section('Not triaged in the first result only', ticketLines(comparison.failedInFirst)),
    ...section('Not triaged in the second result only', ticketLines(comparison.failedInSecond)),
    ...section('Not triaged in both results', ticketLines(comparison.failedInBoth)),
    '',
  ];
  return lines.map(printable).join('\n');
}
