import { reasonOf } from '../command/reason-of.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import { RefusedByTrackerError } from '../ticket/tracker-error.pure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { tooLong } from '../triage/time-limit.pure.ts';
import type { Written } from '../triage/write.types.ts';
import type { MoveTarget } from './move.types.ts';

interface Sender {
  readonly tracker: Tracker;
  readonly config: TriageConfig;
  spent(): number;
}

interface SentState {
  readonly written: Pick<Written, 'move'>;
  readonly reasons: readonly string[];
}

async function change({ tracker, config }: Sender, ticket: Ticket, { to }: MoveTarget): Promise<void> {
  const state = config.states[to];
  if (state?.closes !== undefined) return tracker.close(ticket.id, state.closes);
  const remove = config.states[config.waiting]?.label ?? '';
  return tracker.moveLabel(ticket.id, { add: state?.label ?? '', remove });
}

async function isThere({ tracker, config }: Sender, { id }: Ticket, { to }: MoveTarget): Promise<boolean> {
  const { open, labels } = await tracker.read(id);
  const state = config.states[to];
  return state?.closes === undefined ? hasLabel(labels, state?.label ?? '') : !open;
}

interface Failure {
  readonly ticket: Ticket;
  readonly move: MoveTarget;
  readonly error: unknown;
}

async function afterFailure(sender: Sender, { ticket, move, error }: Failure): Promise<SentState> {
  const problem = `write: ${reasonOf(error)}`;
  const unknown = { written: { move: { ...move, made: 'unknown' as const } }, reasons: [problem] };
  try {
    if (await isThere(sender, ticket, move)) return { written: { move: { ...move, made: true } }, reasons: [] };
    return error instanceof RefusedByTrackerError ? { written: {}, reasons: [problem] } : unknown;
  } catch (unread) {
    return { ...unknown, reasons: [problem, `read the ticket again: ${reasonOf(unread)}`] };
  }
}

export async function sendState(sender: Sender, ticket: Ticket, move: MoveTarget): Promise<SentState> {
  const late = tooLong(sender.spent());
  if (late !== undefined) return { written: {}, reasons: [`move the ticket: ${late}`] };
  try {
    await change(sender, ticket, move);
    return { written: { move: { ...move, made: true } }, reasons: [] };
  } catch (error) {
    return afterFailure(sender, { ticket, move, error });
  }
}
