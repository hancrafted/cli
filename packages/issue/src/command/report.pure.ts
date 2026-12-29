import type { Choice, Proposal } from '../triage/proposal.types.ts';
import type { TriageArgs } from './args.types.ts';
import type { Triaged } from './issue-command.types.ts';

const UNPRINTABLE = /[\p{Cc}\p{Cf}]/gu;

const NOTHING_WRITTEN = 'Nothing was written.';

export const printable = (text: string): string => text.replace(UNPRINTABLE, ' ');

const hostsOf = (connections: readonly string[]): readonly string[] => [
  ...new Set(connections.map((connection) => printable(connection.replace(/^CONNECT /, '')))),
];

const refusedLines = (connections: readonly string[]): readonly string[] =>
  connections.length === 0 ? [] : [`The sandbox refused these connections: ${hostsOf(connections).join(', ')}`];

const choiceLines = (name: string, { value, reason, quote }: Choice): readonly string[] => [
  `${printable(name)}: ${printable(value)}`,
  `  reason: ${printable(reason)}`,
  `  quote: "${printable(quote)}"`,
];

function fieldLines([name, choices]: readonly [string, readonly Choice[]]): readonly string[] {
  if (choices.length === 0) return [`${printable(name)}: none applies`, ''];
  return [...choices.flatMap((choice) => choiceLines(name, choice)), ''];
}

export function problemText(problems: readonly string[], connections: readonly string[] = []): string {
  const lines = problems.map((problem) => `issue triage: ${printable(problem)}`);
  return [...lines, ...refusedLines(connections), ''].join('\n');
}

const listed = (labels: readonly string[]): string => printable(labels.join(', '));

const overruledLines = ({ plan }: Triaged): readonly string[] =>
  (plan?.fields ?? [])
    .filter(({ state }) => state === 'overruled')
    .map(({ field, kept }) =>
      kept.length === 0
        ? `Overruled: a label of ${printable(field)} that triage set was removed.`
        : `Overruled: ${printable(field)} stays ${listed(kept)}.`,
    );

function writtenLines(triaged: Triaged): readonly string[] {
  const { written } = triaged;
  const several = (written.ownComments ?? 0) > 1;
  const lines = [
    written.comment === undefined ? undefined : `The triage comment was ${written.comment}.`,
    several ? `The ticket has ${written.ownComments} triage comments of yours. The newest was updated.` : undefined,
    written.labels.length === 0 ? undefined : `Labels set: ${listed(written.labels)}.`,
  ].filter((line) => line !== undefined);
  return [...overruledLines(triaged), ...(lines.length === 0 ? [NOTHING_WRITTEN] : lines)];
}

function proposalText(args: TriageArgs, triaged: Triaged, proposal: Proposal): string {
  const { outcome } = triaged;
  return [
    `Ticket ${args.ticket}: ${printable(outcome.title ?? '')}`,
    '',
    ...Object.entries(proposal.fields).flatMap(fieldLines),
    ...refusedLines(outcome.refusedConnections),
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
  if (kind === 'dropped') {
    const changes = printable(reasons.join(', '));
    return { out: `Ticket ${args.ticket}: dropped, nothing was written: ${changes}.\n`, err: '' };
  }
  const out = outcome.kind === 'proposed' ? proposalText(args, triaged, outcome.proposal) : '';
  const err = kind === 'failed' ? problemText(reasons, outcome.refusedConnections) : '';
  return { out: kind === 'failed' && !args.write ? '' : out, err };
}

const printableChoice = ({ value, reason, quote }: Choice): Choice => ({
  value: printable(value),
  reason: printable(reason),
  quote: printable(quote),
});

const printableProposal = ({ fields }: Proposal): Proposal => ({
  fields: Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(printableChoice)])),
});

function resultOf(args: TriageArgs, { outcome, kind, reasons, written }: Triaged): object {
  const proposal =
    outcome.kind === 'proposed' && (args.write || kind === 'triaged')
      ? { proposal: printableProposal(outcome.proposal) }
      : {};
  const problems = kind === 'failed' ? { problems: reasons.map(printable) } : {};
  const dropped = kind === 'dropped' ? { dropped: reasons } : {};
  return { ...proposal, ...problems, ...dropped, ...(args.write ? { written } : {}) };
}

function jsonText(args: TriageArgs, triaged: Triaged): string {
  const { ticket, agent, model } = args;
  const refused = hostsOf(triaged.outcome.refusedConnections);
  const object = {
    ticket,
    agent,
    model: model === undefined ? null : printable(model),
    ...resultOf(args, triaged),
    ...(refused.length === 0 ? {} : { refusedConnections: refused }),
  };
  return `${JSON.stringify(object)}\n`;
}

export const triagedText = (args: TriageArgs, triaged: Triaged): Printed =>
  args.json ? { out: jsonText(args, triaged), err: '' } : textOf(args, triaged);
