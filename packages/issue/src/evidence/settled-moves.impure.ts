import { reasonOf } from '../command/reason-of.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { TicketEvent, Tracker } from '../ticket/tracker.types.ts';
import { standsAsLeft, timeOfMove } from './landing.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';
import { landingOf, reversalOf } from './reversal.pure.ts';
import { ticketActs } from './ticket-acts.pure.ts';

interface Asked {
  readonly config: TriageConfig;
  readonly tracker: Tracker;
  readonly records: Records;
}

interface Read {
  state(id: string): Promise<TicketState>;
  events(id: string): Promise<readonly TicketEvent[]>;
}

const NOBODY_KNOWS = 'saw an act of which nobody can tell whether triage made it';

function readOnce(tracker: Tracker, states: readonly TicketState[]): Read {
  const listed = new Map(states.map((state) => [state.id, state]));
  const events = new Map<string, Promise<readonly TicketEvent[]>>();
  return {
    state: async (id) => listed.get(id) ?? (await tracker.read(id)),
    events(id) {
      const reading = events.get(id) ?? tracker.events(id);
      events.set(id, reading);
      return reading;
    },
  };
}

async function settled({ config, records }: Asked, read: Read, move: OwnMove): Promise<Settled> {
  try {
    const ticket = await read.state(move.ticket);
    if (standsAsLeft({ config, move, ticket })) return { move, landed: timeOfMove(move) };
    const events = await read.events(move.ticket);
    const acts = ticketActs({ config, ticket, events, moves: ownMoves(records) });
    const moved = { config, move, acts };
    const landing = landingOf(moved);
    const reversal = reversalOf(moved);
    const since = landing === undefined ? [] : acts.slice(acts.indexOf(landing));
    const problem = since.some(({ doneBy }) => doneBy === 'unclear') ? NOBODY_KNOWS : undefined;
    return { move, landed: landing?.at, reversal, problem };
  } catch (error) {
    return { move, problem: `cannot be read: ${reasonOf(error)}` };
  }
}

export async function settledMoves(asked: Asked, moves: readonly OwnMove[]): Promise<readonly Settled[]> {
  if (moves.length === 0) return [];
  let read: Read;
  try {
    read = readOnce(asked.tracker, await asked.tracker.states());
  } catch (error) {
    const problem = `cannot be read: ${reasonOf(error)}`;
    return moves.map((move) => ({ move, problem }));
  }
  return Promise.all(moves.map((move) => settled(asked, read, move)));
}
