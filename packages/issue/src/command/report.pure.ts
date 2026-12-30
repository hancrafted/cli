import { findingLines, printableFinding } from '../evidence/printable-finding.pure.ts';
import type { Choice, Proposal } from '../triage/proposal.types.ts';
import { leftOutText } from '../triage/reading.pure.ts';
import type { FieldLabels, LabelState } from '../triage/write.types.ts';
import type { TriageArgs } from './args.types.ts';
import type { Triaged } from './issue-command.types.ts';
import { printable } from './printable.pure.ts';

const NOTHING_WRITTEN = 'Nothing was written.';

const hostsOf = (connections: readonly string[]): readonly string[] => [
  ...new Set(connections.map((connection) => printable(connection.replace(/^CONNECT /, '')))),
];

const refusedLines = (connections: readonly string[]): readonly string[] =>
  connections.length === 0 ? [] : [`The sandbox refused these connections: ${hostsOf(connections).join(', ')}`];

const choiceLines = (name: string, { value, reason, quote }: Choice): readonly string[] => [
  `${name}: ${value}`,
  `  reason: ${printable(reason)}`,
  `  quote: "${printable(quote)}"`,
];

function fieldLines([name, choices]: readonly [string, readonly Choice[]]): readonly string[] {
  if (choices.length === 0) return [`${name}: none applies`, ''];
  return [...choices.flatMap((choice) => choiceLines(name, choice)), ''];
}

export function problemText(problems: readonly string[], connections: readonly string[] = []): string {
  const lines = problems.map((problem) => `issue triage: ${printable(problem)}`);
  return [...lines, ...refusedLines(connections), ''].join('\n');
}

const listed = (labels: readonly string[]): string => printable(labels.join(', '));

type Said = (labels: FieldLabels) => string | undefined;

const SAID: Readonly<Partial<Record<LabelState, Said>>> = {
  overruled: ({ field, kept }) =>
    kept.length === 0
      ? `Overruled: a label of ${printable(field)} that triage set was removed.`
      : `Overruled: ${printable(field)} stays ${listed(kept)}.`,
  earlier: ({ field, kept }) => `${printable(field)} stays ${listed(kept)}, which an earlier run set.`,
  unknown: ({ field }) => `It is unknown whether triage set a label of ${printable(field)} before, so it sets none.`,
};

const fieldNotes = ({ plan }: Triaged): readonly (string | undefined)[] =>
  (plan?.fields ?? []).map((labels) => SAID[labels.state]?.(labels));

function labelsLine({ written, plan }: Triaged): string | undefined {
  if (written.labels === 'unknown') return `It is unknown whether triage set ${listed(plan?.add ?? [])}.`;
  return written.labels.length === 0 ? undefined : `Labels set: ${listed(written.labels)}.`;
}

const MADE: Readonly<Record<string, (to: string) => string>> = {
  true: (to) => `Triage moved the ticket to ${to}.`,
  half: (to) => `Triage moved the ticket only by half to ${to}.`,
  unknown: (to) => `It is unknown whether triage moved the ticket to ${to}.`,
};

function movedLine({ written, move }: Triaged): string | undefined {
  const made = written.move;
  if (made !== undefined) return MADE[String(made.made)]?.(printable(made.to));
  if (move?.kind !== 'shown') return undefined;
  return `The state stays, ${printable(move.to)} is only proposed: ${printable(move.why.join(', '))}.`;
}

function writtenLines(triaged: Triaged): readonly string[] {
  const { comment, ownComments = 0 } = triaged.written;
  const lines = [
    comment === undefined ? undefined : `The triage comment was ${comment}.`,
    ownComments > 1 ? `The ticket has ${ownComments} triage comments of yours. The newest was updated.` : undefined,
    labelsLine(triaged),
    movedLine(triaged),
  ].filter((line) => line !== undefined);
  const notes = fieldNotes(triaged).filter((line) => line !== undefined);
  const held = (triaged.heldBack ?? []).map((reason) => `${printable(reason)}.`);
  return [...held, ...notes, ...(lines.length === 0 ? [NOTHING_WRITTEN] : lines)];
}

function leftOutLines({ outcome }: Triaged): readonly string[] {
  const text = leftOutText(outcome.reading?.leftOutComments ?? 0);
  return text === undefined ? [] : [text];
}

function proposalText(args: TriageArgs, triaged: Triaged, proposal: Proposal): string {
  const { outcome } = triaged;
  return [
    `Ticket ${args.ticket}: ${printable(outcome.title ?? '')}`,
    '',
    ...Object.entries(proposal.fields).flatMap(fieldLines),
    ...(outcome.kind === 'proposed' && outcome.finding !== undefined ? findingLines(outcome.finding) : []),
    ...refusedLines(outcome.refusedConnections),
    ...leftOutLines(triaged),
    ...(args.write ? writtenLines(triaged) : [NOTHING_WRITTEN]),
    '',
  ].join('\n');
}

interface Printed {
  readonly out: string;
  readonly err: string;
}

function textOf(args: TriageArgs, triaged: Triaged): Printed {
  const { outcome, kind, reasons } = triaged;
  const leftOut = leftOutLines(triaged).map((line) => `${line}\n`);
  if (kind === 'dropped') {
    const changes = printable(reasons.join(', '));
    return {
      out: [`Ticket ${args.ticket}: dropped, nothing was written: ${changes}.\n`, ...leftOut].join(''),
      err: '',
    };
  }
  const shown = outcome.kind === 'proposed' && (args.write || kind !== 'failed');
  const problems = kind === 'failed' ? problemText(reasons, outcome.refusedConnections) : '';
  return {
    out: shown ? proposalText(args, triaged, outcome.proposal) : '',
    err: shown ? problems : [problems, ...leftOut].join(''),
  };
}

const printableChoice = ({ value, reason, quote }: Choice): Choice => ({
  value,
  reason: printable(reason),
  quote: printable(quote),
});

const printableProposal = ({ fields }: Proposal): Proposal => ({
  fields: Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(printableChoice)])),
});

const offered = ({ proposal, finding }: Extract<Triaged['outcome'], { readonly kind: 'proposed' }>): object => ({
  proposal: printableProposal(proposal),
  ...(finding === undefined ? {} : { finding: printableFinding(finding) }),
});

const movedTo = ({ move, written }: Triaged): object =>
  move === undefined
    ? {}
    : {
        move: {
          to: move.to,
          made: written.move?.made ?? false,
          ...(move.kind === 'shown' ? { reasons: move.why.map(printable) } : {}),
        },
      };

function outcomeOf(args: TriageArgs, { outcome, kind, reasons }: Triaged): object {
  const proposal = outcome.kind === 'proposed' && (args.write || kind === 'triaged') ? offered(outcome) : {};
  const problems = kind === 'failed' ? { problems: reasons.map(printable) } : {};
  const dropped = kind === 'dropped' ? { dropped: reasons } : {};
  return { ...proposal, ...problems, ...dropped };
}

function resultOf(args: TriageArgs, triaged: Triaged): object {
  const { written, heldBack } = triaged;
  const held = heldBack === undefined ? {} : { heldBack: heldBack.map(printable) };
  return { ...outcomeOf(args, triaged), ...held, ...movedTo(triaged), ...(args.write ? { written } : {}) };
}

function jsonText(args: TriageArgs, triaged: Triaged): string {
  const { ticket, agent, model } = args;
  const refused = hostsOf(triaged.outcome.refusedConnections);
  const leftOutComments = triaged.outcome.reading?.leftOutComments ?? 0;
  const object = {
    ticket,
    agent,
    model: model ?? null,
    ...resultOf(args, triaged),
    ...(leftOutComments === 0 ? {} : { leftOutComments }),
    ...(refused.length === 0 ? {} : { refusedConnections: refused }),
  };
  return `${JSON.stringify(object)}\n`;
}

const leftBehindText = ({ outcome: { leftBehind } }: Triaged): string =>
  leftBehind === undefined ? '' : `issue triage: a copy could not be removed: ${printable(leftBehind)}\n`;

export function triagedText(args: TriageArgs, triaged: Triaged): Printed {
  const { out, err } = args.json ? { out: jsonText(args, triaged), err: '' } : textOf(args, triaged);
  return { out, err: `${err}${leftBehindText(triaged)}` };
}
