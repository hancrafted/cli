import type { Choice, Proposal } from './proposal.types.ts';
import { codeSpan } from './safe-text.pure.ts';
import type { FieldLabels, LabelPlan } from './write.types.ts';

interface Given {
  readonly proposal: Proposal;
  readonly plan: LabelPlan;
  readonly missing: readonly string[];
  readonly agent: string;
  readonly model: string | null;
}

const spans = (labels: readonly string[]): string => labels.map(codeSpan).join(', ');

const KEPT = (kept: readonly string[]): string =>
  kept.length === 0 ? 'a label that triage set was removed' : `the ticket keeps ${spans(kept)}`;

function labelLine({ proposed, kept, state }: FieldLabels, missing: readonly string[]): readonly string[] {
  if (state === 'overruled') return [`> Overruled: ${KEPT(kept)}.`];
  if (state === 'present') return [`> The ticket has ${spans(proposed)}.`];
  if (state === 'shown') return [`> Proposed ${spans(proposed)}. Triage does not set it.`];
  if (state === 'none') return [];
  if (missing.length === 0) return [`> Triage sets ${spans(proposed)}.`];
  return [`> Triage set no label, because the repository lacks ${spans(missing)}.`];
}

const choiceLines = (name: string, { value, reason, quote }: Choice): readonly string[] => [
  `> **${name}**: ${codeSpan(value)}`,
  `> - reason: ${codeSpan(reason)}`,
  `> - quote: ${codeSpan(quote)}`,
];

function fieldBlock(given: Given, labels: FieldLabels): string {
  const choices = given.proposal.fields[labels.field] ?? [];
  const lines =
    choices.length === 0
      ? [`> **${labels.field}**: none applies`]
      : choices.flatMap((choice) => choiceLines(labels.field, choice));
  return [...lines, '>', ...labelLine(labels, given.missing)].join('\n');
}

export function commentText(given: Given): string {
  const model = given.model === null ? '' : `, model ${codeSpan(given.model)}`;
  return [
    '### Triage proposal',
    '',
    ...given.plan.fields.flatMap((labels) => [fieldBlock(given, labels), '']),
    `Written by \`hancrafted issue triage\` with ${codeSpan(given.agent)}${model}.`,
  ].join('\n');
}
