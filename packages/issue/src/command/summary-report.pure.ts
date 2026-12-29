import type { AgentUsage } from '@hancrafted/kernel';
import type { Unreadable } from '../record/decision.types.ts';
import type { TicketSummary } from '../record/summary.types.ts';
import { printable } from './report.pure.ts';

interface Given {
  readonly tickets: readonly TicketSummary[];
  readonly unreadable: readonly Unreadable[];
  readonly offline: boolean;
}

const tokens = (usage: AgentUsage | null): string => {
  if (usage?.inputTokens === undefined && usage?.outputTokens === undefined) return 'not reported';
  return `${usage.inputTokens ?? '?'} in, ${usage.outputTokens ?? '?'} out`;
};

const proposalLine = (proposal: TicketSummary['proposal']): string => {
  if (proposal === null) return 'none';
  return Object.entries(proposal)
    .map(([field, values]) => `${field} ${values.length === 0 ? 'none applies' : values.join(' and ')}`)
    .join('; ');
};

const verdictLine = (verdicts: TicketSummary['verdicts']): string => {
  const each = Object.entries(verdicts).map(([part, verdict]) => `${part} ${verdict}`);
  return each.length === 0 ? 'none' : each.join(', ');
};

const labelLine = (labels: TicketSummary['labels']): string => {
  if (labels === null) return 'unknown';
  return labels.length === 0 ? 'none' : labels.join(', ');
};

const ticketLines = (summary: TicketSummary): readonly string[] =>
  [
    `Ticket ${summary.ticket}: ${summary.kind} at ${summary.time}`,
    ...summary.reasons.map((reason) => `  reason: ${reason}`),
    `  labels: ${labelLine(summary.labels)}`,
    `  proposal: ${proposalLine(summary.proposal)}`,
    '  evidence: none',
    `  tokens: ${tokens(summary.usage)}`,
    `  duration: ${(summary.milliseconds / 1000).toFixed(1)} s`,
    `  verdicts: ${verdictLine(summary.verdicts)}`,
  ].map(printable);

export function summaryText({ tickets, unreadable, offline }: Given): string {
  const lines = [
    ...(offline ? ['The tracker was not read, so verdicts are unknown.', ''] : []),
    ...tickets.flatMap((summary) => [...ticketLines(summary), '']),
    ...unreadable.map(({ file, problem }) => printable(`Unreadable record ${file}: ${problem}`)),
    ...(tickets.length === 0 ? ['No decision is recorded.'] : []),
  ];
  return `${lines.join('\n').trimEnd()}\n`;
}

export const summaryJson = ({ tickets, unreadable, offline }: Given): string =>
  `${JSON.stringify({ offline, tickets, unreadable })}\n`;
