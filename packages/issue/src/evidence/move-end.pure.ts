import type { Ticket } from '../ticket/ticket.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { isLanding, otherStatesOn, stateLabel } from './landing.pure.ts';
import type { Moved, MoveTarget } from './move.types.ts';

type MoveEnd =
  | { readonly kind: 'whole'; readonly landed: number }
  | { readonly kind: 'half' | 'foreign'; readonly what: string }
  | { readonly kind: 'absent' | 'unclear' };

interface After extends Omit<Moved, 'move'> {
  readonly move: MoveTarget;
  readonly ticket: Ticket;
}

const plainLogin = (login = ''): string =>
  login
    .toLowerCase()
    .replace(/^app\//, '')
    .replace(/\[bot\]$/, '');

function ownLandings({ config, move, events }: After) {
  const from = Date.parse(move.seenAt ?? move.at);
  return events.filter((event) => event.at >= from && isLanding(config, move, event));
}

const closedByAnother = ({ closedAs = 'something else' }: Ticket): MoveEnd => ({
  kind: 'foreign',
  what: `the ticket was closed as ${closedAs} meanwhile`,
});

function closingEnd(after: After, closes: string): MoveEnd {
  const { ticket } = after;
  if (ticket.open) return { kind: 'absent' };
  const closing = ownLandings(after).findLast(({ reason }) => reason === closes);
  if (closing === undefined) return ticket.closedAs === closes ? { kind: 'unclear' } : closedByAnother(ticket);
  if (closing.actor === undefined) return { kind: 'unclear' };
  if (plainLogin(closing.actor) !== plainLogin(ticket.ownComments.author))
    return { kind: 'foreign', what: `${closing.actor} closed the ticket meanwhile` };
  return { kind: 'whole', landed: closing.at };
}

function halfWay(to: string, states: readonly string[]): MoveEnd {
  const has = states.length === 0 ? 'no label of a state' : `the labels ${states.join(' and ')}`;
  return { kind: 'half', what: `the ticket has ${has} after the move to ${to}, so it is moved by half` };
}

const labelledAt = (after: After): number => ownLandings(after)[0]?.at ?? Date.parse(after.ticket.updatedAt);

function labelEnd(after: After): MoveEnd {
  const { config, move, ticket } = after;
  const target = stateLabel(config, move.to);
  const there = hasLabel(ticket.labels, target);
  const others = otherStatesOn(config, move.to, ticket.labels);
  if (there && others.length === 0) return { kind: 'whole', landed: labelledAt(after) };
  if (!there && hasLabel(ticket.labels, stateLabel(config, config.waiting))) return { kind: 'absent' };
  return halfWay(move.to, there ? [target, ...others] : others);
}

export function endOfMove(after: After): MoveEnd {
  const closes = after.config.states[after.move.to]?.closes;
  return closes === undefined ? labelEnd(after) : closingEnd(after, closes);
}
