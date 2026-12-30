import type { AbsolutePath } from '@hancrafted/kernel';
import { decisionStore } from '../record/decision-store.impure.ts';
import { keptEvents } from '../record/kept-events.impure.ts';
import { countedCalls } from '../ticket/counted-calls.impure.ts';
import { githubTracker } from '../ticket/github-tracker.impure.ts';
import { ticketReader } from '../ticket/ticket-reader.impure.ts';
import type { IssuePorts, Tracked } from './issue-command.types.ts';

const MOST_CALLS = 60;

const CALLS_AFTER_THE_READING = 15;

interface Where {
  readonly repository: string;
  readonly cwd: AbsolutePath;
}

export function trackedOn(ports: IssuePorts, where: Where): Tracked {
  const calls = countedCalls(ports.proc);
  const tracker = githubTracker({ machine: ports.machine, proc: calls.proc }, where);
  const store = decisionStore(ports, where.repository);
  const kept = keptEvents(ports, where.repository);
  const since = (before: number): Tracked => ({
    ...{ tracker, store },
    readerNow: (mostCalls) => ticketReader({ tracker, kept, mostCalls }),
    callsLeft: () => MOST_CALLS - CALLS_AFTER_THE_READING - (calls.made() - before),
    forNextTicket: () => since(calls.made()),
  });
  return since(0);
}
