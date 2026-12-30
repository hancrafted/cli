import type { ExitCode, Io } from '@hancrafted/kernel';
import { asksForEvidence } from '../evidence/asks-for-evidence.pure.ts';
import { readyWithoutEnd, ticketsToLookAt } from '../evidence/every-fifth.pure.ts';
import { heldParts, movesThatCount } from '../evidence/held-parts.pure.ts';
import type { Settled } from '../evidence/move.types.ts';
import { settledMoves } from '../evidence/settled-moves.impure.ts';
import type { DecisionStore, Records } from '../record/decision.types.ts';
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
}

interface Read {
  readonly ticket?: Ticket;
  readonly events?: readonly TicketEvent[];
}

async function readTicket({ args, config, tracker, io }: Given, { ticket: id }: NewestRun): Promise<Read> {
  if (args.offline) return {};
  try {
    const ticket = await tracker.read(id);
    return { ticket, events: asksForEvidence(config) ? await tracker.eventsWithChanges(id) : [] };
  } catch (error) {
    io.err(`issue summary: ticket ${printable(id)}: ${printable(reasonOf(error))}\n`);
    return {};
  }
}

async function settledFor({ args, config, tracker }: Given, records: Records): Promise<readonly Settled[]> {
  if (args.offline) return [];
  const counting = Object.keys(config.parts).flatMap((part) => movesThatCount(config, records, part));
  const moves = new Map([...counting, ...readyWithoutEnd(config, records)].map((move) => [move.id, move]));
  return settledMoves({ config, tracker, records }, [...moves.values()]);
}

export async function summary(given: Given): Promise<ExitCode> {
  const { args, config, store, io } = given;
  const records = store.read();
  const since = args.since === undefined ? Number.NEGATIVE_INFINITY : Date.parse(args.since);
  const settled = await settledFor(given, records);
  const marked = ticketsToLookAt(config, records, settled);
  const tickets = [];
  for (const run of newestRuns(records, since)) {
    const read = await readTicket(given, run);
    tickets.push(ticketSummary({ config, records, run, lookAt: marked.has(run.ticket), ...read }));
  }
  const held = heldParts(config, records, settled);
  const report = { tickets, unreadable: records.unreadable, offline: args.offline, held: Object.values(held) };
  io.out(args.json ? summaryJson(report) : summaryText(report));
  return 0;
}
