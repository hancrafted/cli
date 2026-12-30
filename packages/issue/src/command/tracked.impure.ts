import type { TrackerKind } from '../config/config.types.ts';
import { decisionStore } from '../record/decision-store.impure.ts';
import { keptReads } from '../record/kept-reads.impure.ts';
import { countedCalls } from '../ticket/counted-calls.impure.ts';
import { TRACKER_ADAPTERS } from '../ticket/tracker-adapters.impure.ts';
import { ticketReader } from '../ticket/ticket-reader.impure.ts';
import type { TrackerPlace } from '../ticket/tracker.types.ts';
import type { IssuePorts, Tracked } from './issue-command.types.ts';

const MOST_CALLS = 60;

const CALLS_AFTER_THE_READING = 15;

interface Where extends TrackerPlace {
  readonly kind: TrackerKind;
}

export function trackedOn(ports: IssuePorts, where: Where): Tracked {
  const calls = countedCalls(ports.proc);
  const tracker = TRACKER_ADAPTERS[where.kind]({ machine: ports.machine, proc: calls.proc }, where);
  const store = decisionStore(ports, where.repository);
  const kept = keptReads(ports, where.repository);
  const since = (before: number): Tracked => ({
    ...{ tracker, store },
    readerNow: (mostCalls) => ticketReader({ tracker, kept, mostCalls }),
    callsLeft: () => MOST_CALLS - CALLS_AFTER_THE_READING - (calls.made() - before),
    forNextTicket: () => since(calls.made()),
  });
  return since(0);
}
