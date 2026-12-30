import type { TriageConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { isLanding, otherStatesOn, stateLabel } from './landing.pure.ts';
import type { MoveTarget } from './move.types.ts';
import { sameLogin } from './same-login.pure.ts';

type MoveEnd =
  | { readonly kind: 'whole'; readonly landed: number; readonly leftAt?: string }
  | { readonly kind: 'half' | 'foreign'; readonly what: string }
  | { readonly kind: 'absent' | 'unclear' };

interface After {
  readonly config: TriageConfig;
  readonly move: MoveTarget;
  readonly ticket: Ticket;
  readonly events: readonly TicketEvent[];
}

function ownLandings({ config, move, events }: After) {
  const from = Date.parse(move.seenAt ?? move.at);
  return events.filter((event) => event.at >= from && isLanding(config, move.to, event));
}

function wholeMove({ config, ticket, events }: After, landing: TicketEvent | undefined): MoveEnd {
  if (landing === undefined) return { kind: 'whole', landed: Date.parse(ticket.updatedAt) };
  const waiting = stateLabel(config, config.waiting);
  const isLast = events
    .slice(events.indexOf(landing) + 1)
    .every(({ kind, label = '' }) => kind === 'unlabeled' && hasLabel([waiting], label));
  return { kind: 'whole', landed: landing.at, ...(isLast ? { leftAt: ticket.updatedAt } : {}) };
}

const closedByAnother = ({ closedAs = 'something else' }: Ticket): MoveEnd => ({
  kind: 'foreign',
  what: `the ticket was closed as ${closedAs} meanwhile`,
});

function closingEnd(after: After, closeAs: string): MoveEnd {
  const { ticket } = after;
  if (ticket.open) return { kind: 'absent' };
  const closing = ownLandings(after).at(-1);
  if (closing === undefined) return ticket.closedAs === closeAs ? { kind: 'unclear' } : closedByAnother(ticket);
  const isOwn = sameLogin(closing.actor, ticket.ownComments.author);
  if (isOwn === undefined) return { kind: 'unclear' };
  return isOwn ? wholeMove(after, closing) : { kind: 'foreign', what: `${closing.actor} closed the ticket meanwhile` };
}

function halfWay(to: string, states: readonly string[]): MoveEnd {
  const has = states.length === 0 ? 'no label of a state' : `the labels ${states.join(' and ')}`;
  return { kind: 'half', what: `the ticket has ${has} after the move to ${to}, so it is moved by half` };
}

function labelEnd(after: After): MoveEnd {
  const { config, move, ticket } = after;
  const target = stateLabel(config, move.to);
  const there = hasLabel(ticket.labels, target);
  const others = otherStatesOn(config, move.to, ticket.labels);
  if (there && others.length === 0) return wholeMove(after, ownLandings(after)[0]);
  if (!there && hasLabel(ticket.labels, stateLabel(config, config.waiting))) return { kind: 'absent' };
  return halfWay(move.to, there ? [target, ...others] : others);
}

export function endOfMove(after: After): MoveEnd {
  const closeAs = after.config.states[after.move.to]?.closeAs;
  return closeAs === undefined ? labelEnd(after) : closingEnd(after, closeAs);
}
