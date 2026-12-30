import type { MachineNames } from '@hancrafted/kernel';
import { evidenceBlock } from '../evidence/evidence-comment.pure.ts';
import type { OfferedMove } from '../evidence/move.types.ts';
import { markedComment } from '../ticket/triage-comment.pure.ts';
import type { Comment, Longest } from './comment.types.ts';
import { hasLabel } from './field-labels.pure.ts';
import type { Choice, Proposal } from './proposal.types.ts';
import { leftOutText } from './reading.pure.ts';
import { codeSpan, publicSpan } from './safe-text.pure.ts';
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
  readonly names: MachineNames;
  readonly offered?: OfferedMove;
  readonly ahead?: boolean;
}

const MOST_CHARACTERS = 65_536;

const WHOLE: Longest = { reason: 1000, quote: 1000, output: 2000, scripts: true };

const SHORTER: readonly Longest[] = [
  { ...WHOLE, reason: 300 },
  { ...WHOLE, reason: 100 },
  { ...WHOLE, reason: 0 },
  { ...WHOLE, reason: 0, output: 500 },
  { ...WHOLE, reason: 0, output: 0 },
  { ...WHOLE, reason: 0, output: 0, quote: 100 },
  { ...WHOLE, reason: 0, output: 0, quote: 0 },
  { ...WHOLE, reason: 0, output: 500, scripts: false },
  { reason: 0, quote: 0, output: 0, scripts: false },
];

const PRIVATE_REASON = "The reason is in the record on the Maintainer's machine.";

const CUT = 'This comment is cut, because GitHub takes no comment of more than 65,536 characters.';

const spans = (labels: readonly string[]): string => labels.map((label) => codeSpan(label)).join(', ');

function addedLines({ labels, blocked, ahead }: Given, proposed: readonly string[]): readonly string[] {
  if (ahead === true && !blocked)
    return [`Triage decided to set ${spans(proposed)}. The labels of the ticket show whether that was done.`];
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
  `- reason: ${given.reasonsMayBePublished ? publicSpan(reason, given.names, longest.reason) : PRIVATE_REASON}`,
  `- quote: ${publicSpan(quote, given.names, longest.quote)}`,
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
  const model = given.model === null ? '' : `, model ${publicSpan(given.model, given.names)}`;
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
    ...(given.offered === undefined ? [] : [evidenceBlock(given.offered, { ...longest, names: given.names }), '']),
    notes.filter((note) => note !== undefined).join(' '),
  ].join('\n');
}

const fits = ({ text }: Comment): boolean => markedComment(text).length <= MOST_CHARACTERS;

export function commentText(given: Given): Comment {
  const written = (longest: Longest): Comment => ({
    text: textWith(given, longest),
    ...(longest.scripts ? {} : { gap: 'a script does not fit into the comment' }),
  });
  const whole = written(WHOLE);
  if (fits(whole)) return whole;
  const cut = SHORTER.map(written);
  return cut.find(fits) ?? cut.at(-1) ?? whole;
}
