import { reasonOf } from '../command/reason-of.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { TicketReader } from '../ticket/reader.types.ts';
import { standsAsLeft, timeOfMove } from './landing.pure.ts';
import type { OwnMove, Settled } from './move.types.ts';
import { ownMoves } from './own-moves.pure.ts';
import { landingOf, reversalOf } from './reversal.pure.ts';
import { ticketActs } from './ticket-acts.pure.ts';

interface Asked {
  readonly config: TriageConfig;
  readonly reader: TicketReader;
  readonly records: Records;
}

const NOBODY_KNOWS = 'saw an act of which nobody can tell whether triage made it';

async function settled({ config, records, reader }: Asked, move: OwnMove): Promise<Settled> {
  try {
    const ticket = await reader.state(move.ticket);
    if (standsAsLeft({ config, move, ticket })) return { move, landed: timeOfMove(move) };
    const events = await reader.events(move.ticket);
    const acts = ticketActs({ config, ticket, events, moves: ownMoves(records) });
    const moved = { config, move, acts };
    const landing = landingOf(moved);
    const reversal = reversalOf(moved);
    const since = landing === undefined ? [] : acts.slice(acts.indexOf(landing));
    const problem = since.some(({ doneBy }) => doneBy === 'unclear') ? NOBODY_KNOWS : undefined;
    return { move, landed: landing?.at, reversal, problem };
  } catch (error) {
    return { move, isUnread: true, problem: `cannot be read: ${reasonOf(error)}` };
  }
}

export async function settledMoves(asked: Asked, moves: readonly OwnMove[]): Promise<readonly Settled[]> {
  return Promise.all(moves.map((move) => settled(asked, move)));
}
