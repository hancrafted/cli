import { shownOnly } from '../evidence/move-plan.pure.ts';
import { partOfMove } from '../evidence/move-plan.pure.ts';
import type { MoveTarget, OfferedMove } from '../evidence/move.types.ts';
import type { Records, Unreadable } from '../record/decision.types.ts';
import { fallenBack, withStepsNow } from '../standing/standing-of.pure.ts';
import { judgeParts } from '../standing/standings.impure.ts';
import { historyOf, judgedOf } from '../record/history.pure.ts';
import { changesSince } from '../triage/changes.pure.ts';
import { planLabels } from '../triage/label-plan.pure.ts';
import { tooLateToWrite } from '../triage/time-limit.pure.ts';
import type { Written } from '../triage/write.types.ts';
import type { Writes } from './issue-command.types.ts';
import { noteWrites } from './note-writes.impure.ts';
import { moveWithEvidence } from './move-with-evidence.impure.ts';
import { offerMove } from './offer-move.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import { commentFor, sendComment, sendLabels } from './send-parts.impure.ts';
import type { WriteOutcome, Ready, Write } from './write-triage.types.ts';

const NOTHING: Written = { labels: [] };

const blockedReason = ({ file, problem }: Unreadable): string => `no label was set, because ${file} ${problem}`;

function writesOf({ written, reasons }: WriteOutcome, { plan, offered }: Ready): Writes {
  const move = offered === undefined ? {} : { move: offered.move };
  const kind = reasons.length === 0 ? 'triaged' : 'failed';
  return { kind, reasons, written: { labels: [], ...written }, plan, ...move };
}

async function labelsThenComment(write: Write, ready: Ready): Promise<Writes> {
  const { plan, unreadable, ticket } = ready;
  if (plan.add.length > 0) noteWrites(write, ready);
  const labels = await sendLabels(write, unreadable.length > 0 ? [] : plan.add);
  const { text } = commentFor(write, { ...ready, labels: labels.written.labels, ahead: false });
  const comment = await sendComment(write, ticket, text);
  const blocked = plan.add.length === 0 ? [] : unreadable.map(blockedReason);
  const reasons = [...blocked, ...labels.reasons, ...comment.reasons];
  return writesOf({ written: { ...comment.written, ...labels.written }, reasons }, ready);
}

function targetOf(write: Write, { ticket }: Ready, { finding }: OfferedMove): MoveTarget {
  const { config } = write;
  const { state: to, conclusion: guard } = finding;
  const since = config.parts[partOfMove(config, to) ?? '']?.since;
  return { to, guard, at: new Date(write.now()).toISOString(), since, seenAt: ticket.updatedAt };
}

async function send(write: Write, ready: Ready): Promise<Writes> {
  const { offered } = ready;
  if (offered?.move.kind !== 'move') return labelsThenComment(write, ready);
  const { text, gap } = commentFor(write, { ...ready, labels: [], ahead: true });
  if (gap !== undefined) {
    const move = shownOnly(offered.move.to, gap);
    return labelsThenComment(write, { ...ready, offered: { ...offered, move } });
  }
  const target = targetOf(write, ready, offered);
  noteWrites(write, ready, { ...target, version: write.version });
  const { move, ...outcome } = await moveWithEvidence(write, { ...ready, offered, target }, text);
  return writesOf(outcome, { ...ready, offered: { ...offered, move } });
}

async function asItStands(write: Write, records: Records) {
  const { config, version } = write;
  if (Object.values(config.parts).every(({ step }) => step === 1)) return { write, heldBack: [] };
  const given = { config, records, version, reader: write.readerNow(write.callsLeft()), ...write.onThisMachine() };
  const { standings } = await judgeParts(given);
  const heldBack = fallenBack(standings);
  if (records.unreadable.length > 0) return { write, heldBack };
  return { write: { ...write, config: withStepsNow(config, standings) }, heldBack };
}

async function checkedAndSent(write: Write, records: Records): Promise<Writes> {
  const { tracker, config, reading, proposal } = write;
  const offered = await offerMove(write, records);
  const ticket = await tracker.read(reading.ticket.id);
  const changes = changesSince(reading.ticket, ticket, config);
  if (changes.length > 0) return { kind: 'dropped', reasons: changes, written: NOTHING };
  const late = tooLateToWrite(write.spent());
  if (late !== undefined) return { kind: 'failed', reasons: [late], written: NOTHING };
  const current = { at: Number.POSITIVE_INFINITY, proposal };
  const plan = planLabels(historyOf({ config, records, ticket }, judgedOf(records, ticket.id), current));
  return send(write, { ticket, plan, unreadable: records.unreadable, offered });
}

export async function writeTriage(given: Write): Promise<Writes> {
  try {
    const records = given.store.read();
    const { write, heldBack } = await asItStands(given, records);
    const writes = await checkedAndSent(write, records);
    return heldBack.length === 0 ? writes : { ...writes, heldBack };
  } catch (error) {
    return { kind: 'failed', reasons: [`write: ${reasonOf(error)}`], written: NOTHING };
  }
}
