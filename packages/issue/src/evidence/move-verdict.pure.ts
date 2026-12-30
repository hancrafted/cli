import type { TriageConfig } from '../config/config.types.ts';
import type { Judged } from '../record/field-evidence.types.ts';
import type { Verdict } from '../record/verdict.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import type { OwnMove } from './move.types.ts';
import { reversalOf } from './reversal.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly decision: Judged;
  readonly ticket: Ticket;
  readonly events: readonly TicketEvent[];
  readonly to: string;
}

const NOT_PLANNED = 'not_planned';

const closedAs = ({ events }: Given): string | undefined => events.findLast(({ kind }) => kind === 'closed')?.reason;

function otherState({ config, ticket, to }: Given): boolean {
  return Object.entries(config.states).some(
    ([name, { label }]) =>
      name !== to && name !== config.waiting && label !== undefined && hasLabel(ticket.labels, label),
  );
}

function takenBack(given: Given): boolean {
  const { events, decision, config, to } = given;
  const after = events.filter(({ at }) => at >= Date.parse(decision.time));
  const label = config.states[to]?.label;
  return after.some(
    (event) =>
      event.kind === 'reopened' ||
      (event.kind === 'unlabeled' && label !== undefined && hasLabel([label], event.label ?? '')),
  );
}

function closingVerdict(given: Given, closes: string): Verdict {
  const { ticket } = given;
  if (ticket.open) return otherState(given) ? 'overruled' : 'open';
  return closedAs(given) === closes.replace(' ', '_') ? 'confirmed' : 'overruled';
}

function labelVerdict(given: Given, label: string): Verdict {
  const { ticket } = given;
  if (!ticket.open && closedAs(given) === NOT_PLANNED) return 'overruled';
  if (hasLabel(ticket.labels, label)) return 'confirmed';
  return otherState(given) || !ticket.open ? 'overruled' : 'open';
}

function proposedVerdict(given: Given): Verdict {
  if (takenBack(given)) return 'overruled';
  const state = given.config.states[given.to];
  return state?.closes === undefined ? labelVerdict(given, state?.label ?? '') : closingVerdict(given, state.closes);
}

const isThere = ({ config, ticket, to }: Given): boolean => {
  const state = config.states[to];
  return state?.closes === undefined ? hasLabel(ticket.labels, state?.label ?? '') : !ticket.open;
};

function ownVerdict(given: Given, move: OwnMove): Verdict {
  const { config, ticket, events } = given;
  if (reversalOf({ config, move, ticket, events, now: Date.parse(move.at) }) !== undefined) return 'overruled';
  if (move.when === 'ready' && !ticket.open) return 'confirmed';
  return move.made === 'unknown' && !isThere(given) ? 'unknown' : 'open';
}

export function moveVerdict(given: Omit<Given, 'to'>): Verdict | undefined {
  const { decision } = given;
  const to = decision.finding?.state;
  if (to === undefined) return undefined;
  const made = decision.written.move;
  if (made === undefined) return proposedVerdict({ ...given, to });
  return ownVerdict({ ...given, to }, { ...made, id: decision.id, ticket: decision.ticket });
}
