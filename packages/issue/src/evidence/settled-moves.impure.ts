import { reasonOf } from '../command/reason-of.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { landingOf, standsWhereLeft, timeOfMove } from './landing.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
import { reversalOf } from './reversal.pure.ts';

interface Asked {
  readonly config: TriageConfig;
  readonly tracker: Tracker;
}

type States = ReadonlyMap<string, TicketState>;

async function settled({ config, tracker }: Asked, states: States, move: OwnMove): Promise<Settled> {
  try {
    const ticket = states.get(move.ticket) ?? (await tracker.read(move.ticket));
    if (standsWhereLeft({ config, move, ticket })) return { move, landed: timeOfMove(move) };
    const moved = { config, move, ticket, events: await tracker.events(move.ticket) };
    return { move, landed: landingOf(moved), reversal: reversalOf(moved) };
  } catch (error) {
    return { move, problem: `cannot be read: ${reasonOf(error)}` };
  }
}

export async function settledMoves(asked: Asked, moves: readonly OwnMove[]): Promise<readonly Settled[]> {
  if (moves.length === 0) return [];
  let states: States;
  try {
    states = new Map((await asked.tracker.states()).map((state) => [state.id, state]));
  } catch (error) {
    const problem = `cannot be read: ${reasonOf(error)}`;
    return moves.map((move) => ({ move, problem }));
  }
  return Promise.all(moves.map((move) => settled(asked, states, move)));
}
