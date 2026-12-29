import type { Outcome } from '../triage/outcome.types.ts';
import type { Choice, Proposal } from '../triage/proposal.types.ts';
import type { TriageArgs } from './args.types.ts';

const UNPRINTABLE = /[\p{Cc}\p{Cf}]/gu;

const NOTHING_WRITTEN = 'Nothing was written.';

const printable = (text: string): string => text.replace(UNPRINTABLE, ' ');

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

export function proposalText(ticket: string, outcome: Outcome & { readonly proposal: Proposal }): string {
  return [
    `Ticket ${ticket}: ${printable(outcome.title ?? '')}`,
    '',
    ...Object.entries(outcome.proposal.fields).flatMap(fieldLines),
    ...refusedLines(outcome.refusedConnections),
    NOTHING_WRITTEN,
    '',
  ].join('\n');
}

const printableChoice = ({ value, reason, quote }: Choice): Choice => ({
  value: printable(value),
  reason: printable(reason),
  quote: printable(quote),
});

const printableProposal = ({ fields }: Proposal): Proposal => ({
  fields: Object.fromEntries(Object.entries(fields).map(([name, choices]) => [name, choices.map(printableChoice)])),
});

export function jsonText({ ticket, agent, model }: TriageArgs, outcome: Outcome): string {
  const result =
    outcome.kind === 'proposed'
      ? { proposal: printableProposal(outcome.proposal) }
      : { problems: outcome.problems.map(printable) };
  const refused = hostsOf(outcome.refusedConnections);
  const object = {
    ticket,
    agent,
    model: model === undefined ? null : printable(model),
    ...result,
    ...(refused.length === 0 ? {} : { refusedConnections: refused }),
  };
  return `${JSON.stringify(object)}\n`;
}
