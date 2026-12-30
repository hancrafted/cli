import { decidedMoves } from '../evidence/decided-moves.pure.ts';
import { secondOf, standsAsLeft, wholeSecond } from '../evidence/landing.pure.ts';
import { judgedOf } from '../record/history.pure.ts';
import { versionOf } from '../record/version.pure.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketsAsked, JudgedDecision } from './read-tickets.types.ts';
import { partOf } from './part-of.pure.ts';
import { isSameVersion } from './same-version.pure.ts';

const EVERY_TIME = Number.NEGATIVE_INFINITY;

type Decided = Omit<TicketsAsked, 'reader'>;

function decisionsOf({ config, records }: Decided, ticket: string, part: string): readonly JudgedDecision[] {
  const { transitions, fields = [] } = partOf({ config }, part);
  if (transitions !== undefined) return decidedMoves(records, ticket).filter(({ to }) => transitions.includes(to));
  return judgedOf(records, ticket)
    .filter(({ proposal }) => fields.some((name) => proposal.fields[name] !== undefined))
    .map((decision) => ({ id: decision.id, time: decision.time, version: versionOf(decision) }));
}

export function ticketsDecided(asked: Decided, part: string, since?: string): readonly string[] {
  const from = since === undefined ? EVERY_TIME : wholeSecond(since);
  const isLater = ({ time }: { readonly time: string }) => Date.parse(time) >= from;
  const { decisions, intents } = asked.records;
  const tickets = new Set([...decisions, ...intents].filter(isLater).map(({ ticket }) => ticket));
  return [...tickets].filter((ticket) =>
    decisionsOf(asked, ticket, part).some((each) => isLater(each) && isSameVersion(each.version, asked.version)),
  );
}

function isMoveUnclear(asked: Decided, part: string, state: TicketState): boolean {
  const [first, ...more] = decisionsOf(asked, state.id, part);
  if (first === undefined || Date.parse(state.updatedAt) < secondOf(Date.parse(first.time))) return false;
  const { move } = first;
  return more.length > 0 || move === undefined || !standsAsLeft({ config: asked.config, move, ticket: state });
}

export function needsEvents(asked: Decided, part: string, state: TicketState): boolean {
  if (partOf(asked, part).transitions === undefined) return asked.fell !== undefined && asked.fell > EVERY_TIME;
  return isMoveUnclear(asked, part, state);
}
