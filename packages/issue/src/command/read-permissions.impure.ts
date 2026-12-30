import type { Ticket } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { authorsOf, readingFor } from '../triage/reading.pure.ts';
import type { Reading } from '../triage/reading.types.ts';

export async function readingOf(tracker: Tracker, ticket: Ticket): Promise<Reading> {
  const writers: string[] = [];
  for (const author of authorsOf(ticket)) if (await tracker.mayWrite(author)) writers.push(author);
  return readingFor(ticket, writers);
}
