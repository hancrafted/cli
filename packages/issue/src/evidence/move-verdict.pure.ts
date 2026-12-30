import type { TriageConfig } from '../config/config.types.ts';
import type { Judged } from '../record/field-evidence.types.ts';
import type { Verdict } from '../record/verdict.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { isLanding, landingOf, otherStatesOn, stateLabel, wholeSecond } from './landing.pure.ts';
import type { MoveMade, OwnMove } from './move.types.ts';
import { reversalOf } from './reversal.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly decision: Judged;
  readonly ticket: TicketState;
  readonly events: readonly TicketEvent[];
  readonly moves: readonly OwnMove[];
}

interface Shown extends Given {
  readonly to: string;
  readonly acts: readonly TicketEvent[];
}

const COMPLETED = 'completed';

const REASONS: readonly unknown[] = [COMPLETED, 'not planned'];

const closedForAnotherReason = ({ open, closedAs }: TicketState): boolean => !open && !REASONS.includes(closedAs);

function takenBack({ config, acts, to }: Shown): boolean {
  const { closes, label = '' } = config.states[to] ?? {};
  if (closes === undefined) return acts.some((act) => act.kind === 'unlabeled' && hasLabel([label], act.label ?? ''));
  return acts.some(
    ({ kind }, index) =>
      kind === 'reopened' && acts.slice(0, index).findLast((act) => act.kind === 'closed')?.reason === closes,
  );
}

function gaveOtherState({ config, acts, to, ticket }: Shown): boolean {
  const given = acts.flatMap(({ kind, label = '' }) => (kind === 'labeled' ? [label] : []));
  return otherStatesOn(config, to, [...given, ...ticket.labels]).some(
    (label) => !hasLabel([stateLabel(config, config.waiting)], label),
  );
}

function closingVerdict(shown: Shown, closes: string): Verdict {
  const { ticket } = shown;
  if (takenBack(shown) || gaveOtherState(shown)) return 'overruled';
  if (ticket.open) return 'open';
  if (closedForAnotherReason(ticket)) return 'unknown';
  return ticket.closedAs === closes ? 'confirmed' : 'overruled';
}

function followedAt({ config, acts, to, decision }: Shown): MoveMade | undefined {
  const target = { to, when: 'ready' as const, at: decision.time };
  const given = acts.find((act) => isLanding(config, target, act));
  return given === undefined ? undefined : { ...target, made: true, landedAt: new Date(given.at).toISOString() };
}

const followedVerdict = ({ open, closedAs }: TicketState): Verdict =>
  open || closedAs === COMPLETED ? 'confirmed' : 'overruled';

const unfollowedVerdict = (shown: Shown): Verdict =>
  !shown.ticket.open || gaveOtherState(shown) ? 'overruled' : 'open';

function readyVerdict(shown: Shown): Verdict {
  const { config, ticket, acts, to } = shown;
  const move = followedAt(shown);
  if (move !== undefined && reversalOf({ config, ticket, move, events: acts }) !== undefined) return 'overruled';
  if (closedForAnotherReason(ticket)) return 'unknown';
  const followed = move !== undefined || hasLabel(ticket.labels, stateLabel(config, to));
  return followed ? followedVerdict(ticket) : unfollowedVerdict(shown);
}

function shownVerdict(given: Given, to: string): Verdict {
  const { config, decision, events, moves } = given;
  const from = wholeSecond(decision.time);
  const landings = moves.flatMap((move) => landingOf({ config, move, events }) ?? []);
  const next = Math.min(...landings.filter((at) => at >= from));
  const shown = { ...given, to, acts: events.filter(({ at }) => at >= from && at < next) };
  if (Number.isFinite(next)) return takenBack(shown) ? 'overruled' : 'open';
  const closes = config.states[to]?.closes;
  return closes === undefined ? readyVerdict(shown) : closingVerdict(shown, closes);
}

function ownVerdict({ config, ticket, events }: Given, move: MoveMade): Verdict {
  if (reversalOf({ config, move, ticket, events }) !== undefined) return 'overruled';
  if (move.made === 'half' || landingOf({ config, move, events }) === undefined) return 'unknown';
  if (ticket.open) return 'open';
  if (closedForAnotherReason(ticket)) return 'unknown';
  return move.when === 'ready' ? 'confirmed' : 'open';
}

export function moveVerdict(given: Given): Verdict | undefined {
  const { finding, written } = given.decision;
  if (finding === undefined) return undefined;
  return written.move === undefined ? shownVerdict(given, finding.state) : ownVerdict(given, written.move);
}
