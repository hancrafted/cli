import type { ExitCode, Io } from '@hancrafted/kernel';
import type { Decision, DecisionStore } from '../record/decision.types.ts';
import { newestByTicket, ticketSummary } from '../record/summary.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { SummaryArgs } from './args.types.ts';
import { printable } from './report.pure.ts';
import { summaryJson, summaryText } from './summary-report.pure.ts';

interface Given {
  readonly args: SummaryArgs;
  readonly config: TriageConfig;
  readonly tracker: Tracker;
  readonly store: DecisionStore;
  readonly io: Io;
}

async function readTicket({ args, tracker, io }: Given, { ticket }: Decision): Promise<Ticket | undefined> {
  if (args.offline) return undefined;
  try {
    return await tracker.read(ticket);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    io.err(`issue summary: ticket ${printable(ticket)}: ${printable(reason)}\n`);
    return undefined;
  }
}

export async function summary(given: Given): Promise<ExitCode> {
  const { args, config, store, io } = given;
  const { decisions, unreadable } = store.read();
  const since = args.since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(args.since);
  const tickets = [];
  for (const decision of newestByTicket(decisions, since)) {
    const ticket = await readTicket(given, decision);
    tickets.push(ticketSummary({ config, decisions, decision, ticket }));
  }
  const report = { tickets, unreadable, offline: args.offline };
  io.out(args.json ? summaryJson(report) : summaryText(report));
  return 0;
}
