import { ticketHashOf } from '../ticket/ticket-hash.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { RefusedByTrackerError } from '../ticket/tracker-error.pure.ts';
import { commentText } from '../triage/comment.pure.ts';
import type { Comment } from '../triage/comment.types.ts';
import { shownAsTheyRan } from '../evidence/shown-scripts.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { tooLong } from '../triage/time-limit.pure.ts';
import { reasonOf } from './reason-of.pure.ts';
import type { Sent, Told, Write } from './write-triage.types.ts';

const NOT_AS_IT_RAN =
  'a script holds a name of this machine, an address, a UUID or a colour code, which triage does not publish';

async function afterFailedLabels(write: Write, add: readonly string[], error: unknown): Promise<Sent<'labels'>> {
  const problem = `write: ${reasonOf(error)}`;
  try {
    const { labels } = await write.tracker.read(write.reading.ticket.id);
    const there = add.filter((label) => hasLabel(labels, label));
    if (there.length === add.length) return { written: { labels: there }, reasons: [] };
    return { written: { labels: error instanceof RefusedByTrackerError ? there : 'unknown' }, reasons: [problem] };
  } catch (unread) {
    return { written: { labels: 'unknown' }, reasons: [problem, `read the ticket again: ${reasonOf(unread)}`] };
  }
}

export async function sendLabels(write: Write, add: readonly string[]): Promise<Sent<'labels'>> {
  const { tracker, reading } = write;
  if (add.length === 0) return { written: { labels: [] }, reasons: [] };
  try {
    await tracker.addLabels(reading.ticket.id, add);
    return { written: { labels: add }, reasons: [] };
  } catch (error) {
    return afterFailedLabels(write, add, error);
  }
}

function ticketHashAfter(write: Write, { ticket, labels, ahead, failed }: Told): string | undefined {
  if (ahead || failed === true || labels === 'unknown') return undefined;
  return ticketHashOf(write.hash, write.reading.sent, [...ticket.labels, ...labels]);
}

export function commentFor(write: Write, told: Told): Comment {
  const { plan, labels, offered, ahead } = told;
  const { proposal, agent, model, names } = write;
  const { reasonsMayBePublished, leftOutComments } = write.reading;
  const given = { proposal, agent, model, names, reasonsMayBePublished, leftOutComments };
  const ticketHash = ticketHashAfter(write, told);
  const comment = commentText({ ...given, offered, plan, labels, ahead, ticketHash });
  return shownAsTheyRan(offered, names) ? comment : { ...comment, gap: NOT_AS_IT_RAN };
}

export async function sendComment(
  write: Write,
  { ownComments, id }: Pick<Ticket, 'id' | 'ownComments'>,
  text: string,
): Promise<Sent<'comment' | 'ownComments'>> {
  if (!write.config.writes.comment) return { written: {}, reasons: [] };
  const late = tooLong(write.spent());
  if (late !== undefined) return { written: {}, reasons: [`write the comment: ${late}`] };
  try {
    const sent = await write.tracker.comment(id, text, ownComments);
    return { written: { comment: sent.action, ownComments: sent.ownComments }, reasons: [] };
  } catch (error) {
    return { written: {}, reasons: [`write: ${reasonOf(error)}`] };
  }
}
