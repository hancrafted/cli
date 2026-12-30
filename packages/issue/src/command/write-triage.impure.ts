import type { TriageConfig } from '../config/config.types.ts';
import type { Records, Unreadable } from '../record/decision.types.ts';
import { historyOf, judgedOf } from '../record/history.pure.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { RefusedByTrackerError } from '../ticket/tracker-error.pure.ts';
import { changesSince } from '../triage/changes.pure.ts';
import { commentText } from '../triage/comment.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { planLabels } from '../triage/label-plan.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { Reading } from '../triage/reading.types.ts';
import type { LabelPlan, Written } from '../triage/write.types.ts';
import type { Tracked, Writes } from './issue-command.types.ts';
import { reasonOf } from './reason-of.pure.ts';
import { tooLateToWrite, tooLong } from '../triage/time-limit.pure.ts';

interface Write extends Tracked {
  readonly config: TriageConfig;
  readonly reading: Reading;
  readonly proposal: Proposal;
  readonly id: string;
  readonly agent: string;
  readonly model: string | null;
  now(): number;
  spent(): number;
}

type Sent<Part extends keyof Written> = { readonly written: Pick<Written, Part>; readonly reasons: readonly string[] };

const NOTHING: Written = { labels: [] };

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

async function sendLabels(write: Write, add: readonly string[]): Promise<Sent<'labels'>> {
  const { id, store, tracker, reading } = write;
  const ticket = reading.ticket.id;
  if (add.length === 0) return { written: NOTHING, reasons: [] };
  store.intend({ id, time: new Date(write.now()).toISOString(), ticket, labels: add });
  try {
    await tracker.addLabels(ticket, add);
    return { written: { labels: add }, reasons: [] };
  } catch (error) {
    return afterFailedLabels(write, add, error);
  }
}

interface Commented {
  readonly ticket: Ticket;
  readonly text: string;
}

async function sendComment(write: Write, { ticket, text }: Commented): Promise<Sent<'comment' | 'ownComments'>> {
  if (!write.config.writes.comment) return { written: {}, reasons: [] };
  const late = tooLong(write.spent());
  if (late !== undefined) return { written: {}, reasons: [`write the comment: ${late}`] };
  try {
    const { action, ownComments } = await write.tracker.comment(ticket.id, text, ticket.ownComments);
    return { written: { comment: action, ownComments }, reasons: [] };
  } catch (error) {
    return { written: {}, reasons: [`write: ${reasonOf(error)}`] };
  }
}

interface Ready {
  readonly ticket: Ticket;
  readonly plan: LabelPlan;
  readonly unreadable: readonly Unreadable[];
}

const blockedReason = ({ file, problem }: Unreadable): string => `no label was set, because ${file} ${problem}`;

async function send(write: Write, { ticket, plan, unreadable }: Ready): Promise<Writes> {
  const blocked = unreadable.length > 0;
  const labels = await sendLabels(write, blocked ? [] : plan.add);
  const { reasonsMayBePublished, leftOutComments } = write.reading;
  const told = { reasonsMayBePublished, leftOutComments, agent: write.agent, model: write.model };
  const text = commentText({ ...told, proposal: write.proposal, plan, blocked, labels: labels.written.labels });
  const comment = await sendComment(write, { ticket, text });
  const reasons = [
    ...(plan.add.length === 0 ? [] : unreadable.map(blockedReason)),
    ...labels.reasons,
    ...comment.reasons,
  ];
  const kind = reasons.length === 0 ? 'triaged' : 'failed';
  return { kind, reasons, written: { ...comment.written, ...labels.written }, plan };
}

async function checkedAndSent(write: Write, records: Records): Promise<Writes> {
  const { tracker, config, reading, proposal } = write;
  const ticket = await tracker.read(reading.ticket.id);
  const changes = changesSince(reading.ticket, ticket, config);
  if (changes.length > 0) return { kind: 'dropped', reasons: changes, written: NOTHING };
  const late = tooLateToWrite(write.spent());
  if (late !== undefined) return { kind: 'failed', reasons: [late], written: NOTHING };
  const current = { at: Number.POSITIVE_INFINITY, proposal };
  const plan = planLabels(historyOf({ config, records, ticket }, judgedOf(records, ticket.id), current));
  return send(write, { ticket, plan, unreadable: records.unreadable });
}

export async function writeTriage(write: Write): Promise<Writes> {
  try {
    return await checkedAndSent(write, write.store.read());
  } catch (error) {
    return { kind: 'failed', reasons: [`write: ${reasonOf(error)}`], written: NOTHING };
  }
}
