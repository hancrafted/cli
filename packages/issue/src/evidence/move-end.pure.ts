import type { Ticket } from '../ticket/ticket.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { isLanding, otherStatesOn, stateLabel } from './landing.pure.ts';
import type { Moved, MoveTarget } from './move.types.ts';

type MoveEnd =
  | { readonly kind: 'whole'; readonly landedAt: string }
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

function closingEnd(after: After, closes: string): MoveEnd {
  const { ticket } = after;
  if (ticket.open) return { kind: 'absent' };
  if (ticket.closedAs !== closes)
    return { kind: 'foreign', what: `the ticket was closed as ${ticket.closedAs ?? 'something else'} meanwhile` };
  const closing = ownLandings(after).at(-1);
  if (closing?.actor === undefined) return { kind: 'unclear' };
  if (plainLogin(closing.actor) !== plainLogin(ticket.ownComments.author))
    return { kind: 'foreign', what: `${closing.actor} closed the ticket meanwhile` };
  return { kind: 'whole', landedAt: new Date(closing.at).toISOString() };
}

function halfWay(to: string, states: readonly string[]): MoveEnd {
  const has = states.length === 0 ? 'no label of a state' : `the labels ${states.join(' and ')}`;
  return { kind: 'half', what: `the ticket has ${has} after the move to ${to}, so it is moved by half` };
}

const labelledAt = (after: After): string =>
  new Date(ownLandings(after)[0]?.at ?? Date.parse(after.ticket.updatedAt)).toISOString();

function labelEnd(after: After): MoveEnd {
  const { config, move, ticket } = after;
  const target = stateLabel(config, move.to);
  const there = hasLabel(ticket.labels, target);
  const others = otherStatesOn(config, move.to, ticket.labels);
  if (there && others.length === 0) return { kind: 'whole', landedAt: labelledAt(after) };
  if (!there && hasLabel(ticket.labels, stateLabel(config, config.waiting))) return { kind: 'absent' };
  return halfWay(move.to, there ? [target, ...others] : others);
}

export function endOfMove(after: After): MoveEnd {
  const closes = after.config.states[after.move.to]?.closes;
  return closes === undefined ? labelEnd(after) : closingEnd(after, closes);
}
