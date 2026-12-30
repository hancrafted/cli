import { reasonOf } from '../command/reason-of.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { RefusedByTrackerError } from '../ticket/tracker-error.pure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { tooLong } from '../triage/time-limit.pure.ts';
import type { Written } from '../triage/write.types.ts';
import { endOfMove } from './move-end.pure.ts';
import type { MoveTarget } from './move.types.ts';

const TIME_FOR_GITHUB_TO_SHOW_IT = 2000;

interface Sender {
  readonly tracker: Tracker;
  readonly config: TriageConfig;
  spent(): number;
  wait(milliseconds: number): Promise<void>;
}

interface SentState {
  readonly written: Pick<Written, 'move'>;
  readonly reasons: readonly string[];
  readonly stays?: string;
}

interface Attempt {
  readonly ticket: Ticket;
  readonly move: MoveTarget;
  readonly error?: unknown;
}

async function change({ tracker, config }: Sender, { ticket, move }: Attempt): Promise<void> {
  const state = config.states[move.to];
  if (state?.closeAs !== undefined) return tracker.close(ticket.id, state.closeAs);
  const remove = config.states[config.waiting]?.label ?? '';
  return tracker.moveLabel(ticket.id, { add: state?.label ?? '', remove });
}

async function endNow({ tracker, config }: Sender, { ticket: { id }, move }: Attempt) {
  return endOfMove({ config, move, ticket: await tracker.read(id), events: await tracker.events(id) });
}

async function endAfter(sender: Sender, attempt: Attempt) {
  const end = await endNow(sender, attempt);
  if (end.kind !== 'unclear' && (end.kind !== 'absent' || attempt.error !== undefined)) return end;
  await sender.wait(TIME_FOR_GITHUB_TO_SHOW_IT);
  return endNow(sender, attempt);
}

const problemsOf = ({ error }: Attempt): readonly string[] =>
  error === undefined ? [] : [`write: ${reasonOf(error)}`];

function sentWith(attempt: Attempt, end: Awaited<ReturnType<typeof endNow>>): SentState {
  const { move, error } = attempt;
  if (end.kind === 'whole') {
    const landedAt = new Date(end.landed).toISOString();
    const left = end.leftAt === undefined ? {} : { leftAt: end.leftAt };
    return { written: { move: { ...move, made: true, landedAt, ...left } }, reasons: [] };
  }
  if (end.kind === 'foreign') return { written: {}, reasons: [], stays: end.what };
  const problems = problemsOf(attempt);
  if (end.kind === 'half') return { written: { move: { ...move, made: 'half' } }, reasons: [...problems, end.what] };
  if (error instanceof RefusedByTrackerError) return { written: {}, reasons: problems };
  const unseen = problems.length === 0 ? ['GitHub took the move, and does not show it'] : problems;
  return { written: { move: { ...move, made: 'unknown' } }, reasons: unseen };
}

async function settled(sender: Sender, attempt: Attempt): Promise<SentState> {
  try {
    return sentWith(attempt, await endAfter(sender, attempt));
  } catch (unread) {
    const reasons = [...problemsOf(attempt), `read the ticket again: ${reasonOf(unread)}`];
    return { written: { move: { ...attempt.move, made: 'unknown' } }, reasons };
  }
}

export async function sendState(sender: Sender, ticket: Ticket, move: MoveTarget): Promise<SentState> {
  const late = tooLong(sender.spent());
  if (late !== undefined) return { written: {}, reasons: [`move the ticket: ${late}`] };
  try {
    await change(sender, { ticket, move });
  } catch (error) {
    return settled(sender, { ticket, move, error });
  }
  return settled(sender, { ticket, move });
}
