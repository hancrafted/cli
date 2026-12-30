import type { TriageConfig } from '../config/config.types.ts';
import type { Offered } from '../evidence/move.types.ts';
import type { Finding } from '../evidence/finding.types.ts';
import { heldReason } from '../evidence/held-parts.impure.ts';
import { movePlan, partOfMove } from '../evidence/move-plan.pure.ts';
import type { MoveTarget } from '../evidence/move.types.ts';
import { closedByTriage } from '../evidence/own-moves.pure.ts';
import { sendState } from '../evidence/send-state.impure.ts';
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
  readonly finding?: Finding;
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
  const { tracker, reading } = write;
  if (add.length === 0) return { written: NOTHING, reasons: [] };
  try {
    await tracker.addLabels(reading.ticket.id, add);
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
  readonly offered?: Offered;
}

const blockedReason = ({ file, problem }: Unreadable): string => `no label was set, because ${file} ${problem}`;

interface Told extends Ready {
  readonly labels: Written['labels'];
  readonly ahead: boolean;
}

function textFor(write: Write, { plan, labels, unreadable, offered, ahead }: Told): string {
  const { reasonsMayBePublished, leftOutComments } = write.reading;
  const told = { reasonsMayBePublished, leftOutComments, agent: write.agent, model: write.model };
  const blocked = unreadable.length > 0;
  return commentText({ ...told, proposal: write.proposal, plan, blocked, labels, ahead, offered });
}

function noteBefore(write: Write, { plan, offered }: Ready, at: string): MoveTarget | undefined {
  const { id, store, reading } = write;
  const add = plan.add;
  const move = offered?.move.kind === 'move' ? { to: offered.move.to, when: offered.move.when, at } : undefined;
  if (add.length === 0 && move === undefined) return undefined;
  store.intend({ id, time: at, ticket: reading.ticket.id, labels: add, ...(move === undefined ? {} : { move }) });
  return move;
}

interface Outcome {
  readonly written: Partial<Written>;
  readonly reasons: readonly string[];
}

const outcomeOf = ({ written, reasons }: Outcome, plan: LabelPlan): Writes => ({
  kind: reasons.length === 0 ? 'triaged' : 'failed',
  reasons,
  written: { labels: [], ...written },
  plan,
});

async function labelsThenComment(write: Write, ready: Ready): Promise<Writes> {
  const { plan, unreadable, ticket } = ready;
  const labels = await sendLabels(write, unreadable.length > 0 ? [] : plan.add);
  const text = textFor(write, { ...ready, labels: labels.written.labels, ahead: false });
  const comment = await sendComment(write, { ticket, text });
  const blocked = plan.add.length === 0 ? [] : unreadable.map(blockedReason);
  const reasons = [...blocked, ...labels.reasons, ...comment.reasons];
  return outcomeOf({ written: { ...comment.written, ...labels.written }, reasons }, plan);
}

async function commentLabelsState(write: Write, ready: Ready, move: MoveTarget): Promise<Writes> {
  const { plan, ticket } = ready;
  const text = textFor(write, { ...ready, labels: [], ahead: true });
  const comment = await sendComment(write, { ticket, text });
  if (comment.reasons.length > 0) return outcomeOf(comment, plan);
  const labels = await sendLabels(write, plan.add);
  const written = { ...comment.written, ...labels.written };
  if (labels.reasons.length > 0) return outcomeOf({ written, reasons: labels.reasons }, plan);
  const state = await sendState(write, ticket, move);
  return outcomeOf({ written: { ...written, ...state.written }, reasons: state.reasons }, plan);
}

function send(write: Write, ready: Ready): Promise<Writes> {
  const at = new Date(write.now()).toISOString();
  const move = noteBefore(write, ready, at);
  return move === undefined ? labelsThenComment(write, ready) : commentLabelsState(write, ready, move);
}

async function offeredFor(write: Write, records: Records): Promise<Offered | undefined> {
  const { finding, config, tracker, reading } = write;
  if (finding === undefined) return undefined;
  const part = partOfMove(config, finding.state);
  const step = config.parts[part ?? '']?.step;
  const held =
    part === undefined || step !== 2
      ? undefined
      : await heldReason({ config, records, tracker, part, now: write.now() });
  const publishable = reading.reasonsMayBePublished;
  const known = { closedBefore: closedByTriage(records, reading.ticket.id), unreadable: records.unreadable.length > 0 };
  const move = movePlan({ config, finding, held, publishable, ...known });
  return { finding, move, publishable };
}

async function checkedAndSent(write: Write, records: Records): Promise<Writes> {
  const { tracker, config, reading, proposal } = write;
  const offered = await offeredFor(write, records);
  const ticket = await tracker.read(reading.ticket.id);
  const changes = changesSince(reading.ticket, ticket, config);
  if (changes.length > 0) return { kind: 'dropped', reasons: changes, written: NOTHING };
  const late = tooLateToWrite(write.spent());
  if (late !== undefined) return { kind: 'failed', reasons: [late], written: NOTHING };
  const current = { at: Number.POSITIVE_INFINITY, proposal };
  const plan = planLabels(historyOf({ config, records, ticket }, judgedOf(records, ticket.id), current));
  const writes = await send(write, { ticket, plan, unreadable: records.unreadable, offered });
  return offered === undefined ? writes : { ...writes, move: offered.move };
}

export async function writeTriage(write: Write): Promise<Writes> {
  try {
    return await checkedAndSent(write, write.store.read());
  } catch (error) {
    return { kind: 'failed', reasons: [`write: ${reasonOf(error)}`], written: NOTHING };
  }
}
