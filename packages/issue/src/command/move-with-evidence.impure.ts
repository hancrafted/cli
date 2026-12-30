import { shownOnly } from '../evidence/move-plan.pure.ts';
import type { MovePlan, MoveTarget, OfferedMove } from '../evidence/move.types.ts';
import { otherCode } from '../evidence/present-code.impure.ts';
import { sendState } from '../evidence/send-state.impure.ts';
import type { Written } from '../triage/write.types.ts';
import { changesSince } from '../triage/changes.pure.ts';
import { noteWrites } from './note-writes.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { commentFor, sendComment, sendLabels } from './send-parts.impure.ts';
import type { WriteOutcome, Ready, Write } from './write-triage.types.ts';

interface Moving extends Ready {
  readonly offered: OfferedMove;
  readonly target: MoveTarget;
}

interface Moved extends WriteOutcome {
  readonly move: MovePlan;
}

interface Stay extends WriteOutcome {
  readonly why: readonly string[];
}

async function commentOnStay(write: Write, moving: Moving, { move, ...stay }: Moved): Promise<Moved> {
  const { labels = [] } = stay.written;
  const offered = { ...moving.offered, move };
  try {
    const now = await write.tracker.read(moving.ticket.id);
    const failed = stay.reasons.length > 0;
    const { text } = commentFor(write, { ...moving, offered, labels, ahead: false, failed });
    const { reasons } = await sendComment(write, now, text);
    return { ...stay, move, reasons: [...stay.reasons, ...reasons] };
  } catch (error) {
    const reason = `the comment still announces the move: ${reasonOf(error)}`;
    return { ...stay, move, reasons: [...stay.reasons, reason] };
  }
}

const stayed = (moving: Moving, { why, written, reasons }: Stay): Moved => ({
  written,
  reasons,
  move: shownOnly(moving.target.to, ...why),
});

async function stateStep(write: Write, moving: Moving, added: readonly string[]) {
  const { ticket, target, offered } = moving;
  const { tracker, config } = write;
  const now = await tracker.read(ticket.id);
  const expected = { ...ticket, labels: [...new Set([...ticket.labels, ...added])] };
  const changes = changesSince(expected, now, config);
  if (changes.length > 0)
    return { written: {}, reasons: [], stays: `after the comment was written, ${changes.join(' and ')}` };
  const other = await otherCode(tracker, offered.finding.commit);
  if (other !== undefined) return { written: {}, reasons: [], stays: other };
  const { author: by } = now.ownComments;
  const at = new Date(write.now()).toISOString();
  const move = { ...target, at, seenAt: now.updatedAt, ...(by === undefined ? {} : { by }) };
  noteWrites(write, moving, { ...move, version: write.version, begun: true });
  return sendState(write, now, move);
}

async function stateAfter(write: Write, moving: Moving, before: Partial<Written>): Promise<Moved> {
  const { offered } = moving;
  try {
    const { written, reasons, stays } = await stateStep(write, moving, moving.plan.add);
    const all = { written: { ...before, ...written }, reasons };
    if (written.move !== undefined) return { ...all, move: offered.move };
    return await commentOnStay(write, moving, stayed(moving, { ...all, why: stays === undefined ? reasons : [stays] }));
  } catch (error) {
    const reasons = [`before the move: ${reasonOf(error)}`];
    return commentOnStay(write, moving, stayed(moving, { written: before, reasons, why: reasons }));
  }
}

export async function moveWithEvidence(write: Write, moving: Moving, text: string): Promise<Moved> {
  const { plan, ticket } = moving;
  const comment = await sendComment(write, ticket, text);
  if (comment.reasons.length > 0)
    return stayed(moving, { ...comment, why: ['the comment that shows the evidence was not written'] });
  const labels = await sendLabels(write, plan.add);
  const written = { ...comment.written, ...labels.written };
  if (labels.reasons.length === 0) return stateAfter(write, moving, written);
  const why = ['the labels of the fields were not all set'];
  return commentOnStay(write, moving, stayed(moving, { written, reasons: labels.reasons, why }));
}
