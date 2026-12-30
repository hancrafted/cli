import type { ExitCode, Io } from '@hancrafted/kernel';
import { asksForEvidence } from '../evidence/asks-for-evidence.pure.ts';
import { heldParts } from '../evidence/held-parts.impure.ts';
import type { DecisionStore } from '../record/decision.types.ts';
import { newestRuns } from '../record/newest-runs.pure.ts';
import { ticketSummary } from '../record/summary.pure.ts';
import type { NewestRun } from '../record/summary.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent, Tracker } from '../ticket/tracker.types.ts';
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
  readonly now: number;
}

interface Read {
  readonly ticket?: Ticket;
  readonly events?: readonly TicketEvent[];
}

async function readTicket({ args, config, tracker, io }: Given, { ticket: id }: NewestRun): Promise<Read> {
  if (args.offline) return {};
  try {
    const ticket = await tracker.read(id);
    return { ticket, events: asksForEvidence(config) ? await tracker.events(id) : [] };
  } catch (error) {
    io.err(`issue summary: ticket ${printable(id)}: ${printable(reasonOf(error))}\n`);
    return {};
  }
}

export async function summary(given: Given): Promise<ExitCode> {
  const { args, config, store, tracker, io, now } = given;
  const records = store.read();
  const since = args.since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(args.since);
  const tickets = [];
  for (const run of newestRuns(records, since)) {
    const read = await readTicket(given, run);
    tickets.push(ticketSummary({ config, records, run, now, ...read }));
  }
  const held = args.offline ? {} : await heldParts({ config, records, tracker, now });
  const report = { tickets, unreadable: records.unreadable, offline: args.offline, held: Object.values(held) };
  io.out(args.json ? summaryJson(report) : summaryText(report));
  return 0;
}
