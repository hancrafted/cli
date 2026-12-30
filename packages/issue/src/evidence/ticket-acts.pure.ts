import type { TriageConfig } from '../config/config.types.ts';
import { LAG_OF_AN_EVENT } from '../ticket/lag.pure.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { firstTime, isLanding, lastTime, stateLabel, timeOfMove } from './landing.pure.ts';
import type { Act, OwnMove } from './move.types.ts';
import { sameLogin } from './same-login.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly ticket: TicketState;
  readonly events: readonly TicketEvent[];
  readonly moves: readonly OwnMove[];
}

const isKnown = ({ made }: OwnMove): boolean => made === true;

const newestFirst = (left: OwnMove, right: OwnMove): number => timeOfMove(right) - timeOfMove(left);

function claimed(acts: readonly Act[], index: number, claim: Pick<Act, 'doneBy' | 'move'>): readonly Act[] {
  return acts.map((act, each) => (each === index ? { ...act, ...claim } : act));
}

function mayBe(config: TriageConfig, move: OwnMove, act: Act): boolean {
  if (act.move !== undefined || act.change !== undefined || !isLanding(config, move.to, act)) return false;
  return act.at >= firstTime(move) && act.at <= lastTime(move) + (isKnown(move) ? LAG_OF_AN_EVENT : 0);
}

function landingThatGithubHides(config: TriageConfig, move: OwnMove): Act {
  const closeAs = config.states[move.to]?.closeAs;
  const closing = { kind: 'closed' as const, reason: closeAs };
  const label = { kind: 'labeled' as const, label: stateLabel(config, move.to) };
  return { ...(closeAs === undefined ? label : closing), at: timeOfMove(move), doneBy: 'triage', move: move.id };
}

const withKnownLanding =
  (config: TriageConfig) =>
  (acts: readonly Act[], move: OwnMove): readonly Act[] => {
    const could = acts.map((act) => mayBe(config, move, act));
    const exact = acts.findIndex((act, index) => could[index] === true && act.at === timeOfMove(move));
    const index = exact === -1 ? could.lastIndexOf(true) : exact;
    if (index !== -1) return claimed(acts, index, { doneBy: 'triage', move: move.id });
    const next = acts.findIndex(({ at }) => at >= timeOfMove(move));
    const landing = landingThatGithubHides(config, move);
    return next === -1 ? [...acts, landing] : [...acts.slice(0, next), landing, ...acts.slice(next)];
  };

const withUncertainLanding =
  (config: TriageConfig) =>
  (acts: readonly Act[], move: OwnMove): readonly Act[] => {
    const index = acts.findIndex((act) => mayBe(config, move, act) && sameLogin(act.actor, move.by) !== false);
    if (index === -1) return acts;
    const isHalf = move.made === 'half' && sameLogin(acts[index]?.actor, move.by) === true;
    return claimed(acts, index, { doneBy: isHalf ? 'triage' : 'unclear', move: move.id });
  };

function actThatGithubHides({ open, closedAs }: TicketState, last: Act | undefined) {
  const wasClosed = last?.kind === 'closed';
  if (open) return wasClosed ? { kind: 'reopened' as const } : undefined;
  if (closedAs === undefined || (wasClosed && last.reason === closedAs)) return undefined;
  return { kind: 'closed' as const, reason: closedAs };
}

function withStateOfToday(acts: readonly Act[], ticket: TicketState): readonly Act[] {
  const last = acts.findLast(({ kind }) => kind === 'closed' || kind === 'reopened');
  const readAt = Date.parse(ticket.updatedAt);
  const hidden = actThatGithubHides(ticket, last);
  if (hidden === undefined || (last !== undefined && last.at > readAt + LAG_OF_AN_EVENT)) return acts;
  return [...acts, { ...hidden, at: ticket.closedAt ?? readAt, doneBy: 'human' }];
}

export function ticketActs({ config, ticket, events, moves }: Given): readonly Act[] {
  const own = moves.filter((move) => move.ticket === ticket.id).sort(newestFirst);
  const all: readonly Act[] = events.map((event) => ({ ...event, doneBy: 'human' }));
  const known = own.filter(isKnown).reduce(withKnownLanding(config), all);
  const today = withStateOfToday(known, ticket);
  return own.filter((move) => !isKnown(move)).reduce(withUncertainLanding(config), today);
}
