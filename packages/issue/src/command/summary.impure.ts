import type { ExitCode, Io } from '@hancrafted/kernel';
import type { DecisionStore } from '../record/decision.types.ts';
import { newestRuns } from '../record/newest-runs.pure.ts';
import { ticketSummary } from '../record/summary.pure.ts';
import type { NewestRun } from '../record/summary.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { SummaryArgs } from './args.types.ts';
import { reasonOf } from './reason-of.pure.ts';
import { printable } from './printable.pure.ts';
import { summaryJson, summaryText } from './summary-report.pure.ts';

interface Given {
  readonly args: SummaryArgs;
  readonly config: TriageConfig;
  readonly tracker: Tracker;
  readonly store: DecisionStore;
  readonly io: Io;
}

async function readTicket({ args, tracker, io }: Given, { ticket }: NewestRun): Promise<Ticket | undefined> {
  if (args.offline) return undefined;
  try {
    return await tracker.read(ticket);
  } catch (error) {
    io.err(`issue summary: ticket ${printable(ticket)}: ${printable(reasonOf(error))}\n`);
    return undefined;
  }
}

export async function summary(given: Given): Promise<ExitCode> {
  const { args, config, store, io } = given;
  const records = store.read();
  const since = args.since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(args.since);
  const tickets = [];
  for (const run of newestRuns(records, since)) {
    const ticket = await readTicket(given, run);
    tickets.push(ticketSummary({ config, records, run, ticket }));
  }
  const report = { tickets, unreadable: records.unreadable, offline: args.offline };
  io.out(args.json ? summaryJson(report) : summaryText(report));
  return 0;
}
