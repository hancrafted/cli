import type { Ticket } from '../ticket/ticket.types.ts';
import { RefusedByTrackerError } from '../ticket/tracker-error.pure.ts';
import { commentText } from '../triage/comment.pure.ts';
import type { Comment } from '../triage/comment.types.ts';
import { publicTexts, scriptsOf } from '../evidence/public-texts.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { tooLong } from '../triage/time-limit.pure.ts';
import { reasonOf } from './reason-of.pure.ts';
import type { Sent, Told, Write } from './write-triage.types.ts';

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

export function commentFor(write: Write, { plan, labels, unreadable, offered, ahead }: Told): Comment {
  const { reasonsMayBePublished, leftOutComments } = write.reading;
  const told = { reasonsMayBePublished, leftOutComments, agent: write.agent, model: write.model };
  const blocked = unreadable.length > 0;
  const open = publicTexts({ proposal: write.proposal, offered }, write.names);
  const comment = commentText({ ...told, ...open, plan, blocked, labels, ahead });
  const same = JSON.stringify(scriptsOf(offered)) === JSON.stringify(scriptsOf(open.offered));
  return same ? comment : { ...comment, gap: 'a script holds a name of this machine, which triage does not publish' };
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
