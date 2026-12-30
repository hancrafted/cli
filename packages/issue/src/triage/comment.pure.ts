import { evidenceBlock } from '../evidence/evidence-comment.pure.ts';
import type { Offered } from '../evidence/move.types.ts';
import { markedComment } from '../ticket/triage-comment.pure.ts';
import { hasLabel } from './field-labels.pure.ts';
import type { Choice, Proposal } from './proposal.types.ts';
import { leftOutText } from './reading.pure.ts';
import { codeSpan } from './safe-text.pure.ts';
import type { FieldLabels, LabelPlan, Written } from './write.types.ts';

interface Given {
  readonly proposal: Proposal;
  readonly plan: LabelPlan;
  readonly labels: Written['labels'];
  readonly blocked: boolean;
  readonly reasonsMayBePublished: boolean;
  readonly leftOutComments: number;
  readonly agent: string;
  readonly model: string | null;
  readonly offered?: Offered;
  readonly ahead?: boolean;
}

interface Longest {
  readonly reason: number;
  readonly quote: number;
  readonly code: number;
}

const MOST_CHARACTERS = 65_536;

const WHOLE: Longest = { reason: 1000, quote: 1000, code: 20_000 };

const SHORTER: readonly Longest[] = [
  { reason: 300, quote: 1000, code: 8000 },
  { reason: 100, quote: 1000, code: 4000 },
  { reason: 0, quote: 1000, code: 1000 },
  { reason: 0, quote: 100, code: 0 },
  { reason: 0, quote: 0, code: 0 },
];

const PRIVATE_REASON = "The reason is in the record on the Maintainer's machine.";

const CUT = 'The reasons are cut, because GitHub takes no comment of more than 65,536 characters.';

const spans = (labels: readonly string[]): string => labels.map((label) => codeSpan(label)).join(', ');

function addedLines({ labels, blocked, ahead }: Given, proposed: readonly string[]): readonly string[] {
  if (ahead === true && !blocked) return [`Triage then sets ${spans(proposed)}.`];
  if (blocked) return ['Triage set no label, because a record of its earlier runs cannot be read.'];
  if (labels === 'unknown') return [`It is unknown whether triage set ${spans(proposed)}.`];
  const set = proposed.filter((label) => hasLabel(labels, label));
  const failed = proposed.filter((label) => !hasLabel(labels, label));
  return [
    ...(set.length === 0 ? [] : [`Triage set ${spans(set)}.`]),
    ...(failed.length === 0 ? [] : [`Triage could not set ${spans(failed)}.`]),
  ];
}

const overruledLine = (kept: readonly string[]): string =>
  kept.length === 0 ? 'Overruled: a label that triage set was removed.' : `Overruled: the ticket keeps ${spans(kept)}.`;

function labelLines(given: Given, { proposed, kept, state }: FieldLabels): readonly string[] {
  const lines: Readonly<Record<typeof state, readonly string[]>> = {
    add: addedLines(given, proposed),
    overruled: [overruledLine(kept)],
    earlier: [`The ticket keeps ${spans(kept)}, set by an earlier run.`],
    unknown: ['It is unknown whether triage set a label of this field before, so it sets none.'],
    present: [`The ticket has ${spans(proposed)}.`],
    shown: [`Proposed ${spans(proposed)}. Triage sets no label of this field yet.`],
    none: [],
  };
  return lines[state];
}

const choiceLines = (given: Given, longest: Longest, { value, reason, quote }: Choice): readonly string[] => [
  codeSpan(value),
  `- reason: ${given.reasonsMayBePublished ? codeSpan(reason, longest.reason) : PRIVATE_REASON}`,
  `- quote: ${codeSpan(quote, longest.quote)}`,
];

function fieldBlock(given: Given, longest: Longest, labels: FieldLabels): string {
  const name = `**${labels.field}**: `;
  const choices = given.proposal.fields[labels.field] ?? [];
  const lines = choices.flatMap((choice) => {
    const [value, ...evidence] = choiceLines(given, longest, choice);
    return [`${name}${value}`, ...evidence];
  });
  const shown = choices.length === 0 ? [`${name}none applies`] : lines;
  return [...shown, '', ...labelLines(given, labels)].map((line) => `> ${line}`.trimEnd()).join('\n');
}

function textWith(given: Given, longest: Longest): string {
  const model = given.model === null ? '' : `, model ${codeSpan(given.model)}`;
  const notes = [
    leftOutText(given.leftOutComments),
    longest === WHOLE ? undefined : CUT,
    `Written by \`hancrafted issue triage\` with ${codeSpan(given.agent)}${model}.`,
    'The next run overwrites edits in this comment.',
  ];
  return [
    '### Triage proposal',
    '',
    ...given.plan.fields.flatMap((labels) => [fieldBlock(given, longest, labels), '']),
    ...(given.offered === undefined ? [] : [evidenceBlock(given.offered, longest), '']),
    notes.filter((note) => note !== undefined).join(' '),
  ].join('\n');
}

export function commentText(given: Given): string {
  const whole = textWith(given, WHOLE);
  const fits = (text: string): boolean => markedComment(text).length <= MOST_CHARACTERS;
  if (fits(whole)) return whole;
  const cut = SHORTER.map((longest) => textWith(given, longest));
  return cut.find(fits) ?? cut.at(-1) ?? whole;
}
