import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { landingOf, stateLabel } from './landing.pure.ts';
import type { Moved, Reversal } from './move.types.ts';

const NOT_PLANNED = 'not planned';

const DUPLICATE = 'duplicate';

function undoneByLabel({ config, move }: Moved, { kind, label = '' }: TicketEvent): string | undefined {
  if (kind === 'unlabeled')
    return hasLabel([stateLabel(config, move.to)], label) ? `lost the label ${label}` : undefined;
  const others = Object.keys(config.states).filter((state) => state !== move.to);
  const state = others.find((each) => hasLabel([stateLabel(config, each)], label));
  return kind === 'labeled' && state !== undefined ? `got the label ${label}` : undefined;
}

const isClosedAfter = (events: readonly TicketEvent[]): boolean =>
  events.findLast(({ kind }) => kind === 'closed' || kind === 'reopened')?.kind === 'closed';

function readyUndone(moved: Moved, after: readonly TicketEvent[]): Reversal | undefined {
  const undone = after.flatMap((event, index) => {
    if (event.kind === 'closed' && event.reason === NOT_PLANNED)
      return [{ at: event.at, what: 'was closed as not planned' }];
    const what = isClosedAfter(after.slice(0, index)) ? undefined : undoneByLabel(moved, event);
    return what === undefined ? [] : [{ at: event.at, what }];
  });
  return undone[0];
}

function closedOtherwise({ closedAs }: TicketState, closes: string): string | undefined {
  if (closedAs === undefined || closedAs === closes || closedAs === DUPLICATE) return undefined;
  return `is closed as ${closedAs}`;
}

function closingUndone({ ticket, move }: Moved, closes: string, after: readonly TicketEvent[]): Reversal | undefined {
  const reopened = after.find(({ kind }) => kind === 'reopened');
  if (reopened !== undefined) return { at: reopened.at, what: 'was reopened' };
  const openAgain = move.made === true ? 'is open again' : undefined;
  const what = ticket.open ? openAgain : closedOtherwise(ticket, closes);
  return what === undefined ? undefined : { at: ticket.closedAt ?? Date.parse(move.at), what };
}

export function reversalOf(moved: Moved): Reversal | undefined {
  const landed = landingOf(moved);
  if (landed === undefined) return undefined;
  const after = moved.events.filter(({ at }) => at >= landed);
  const closes = moved.config.states[moved.move.to]?.closes;
  return closes === undefined ? readyUndone(moved, after) : closingUndone(moved, closes, after);
}
