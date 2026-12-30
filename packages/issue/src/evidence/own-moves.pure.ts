import type { Records } from '../record/decision.types.ts';
import type { OwnMove } from './move.types.ts';

export function ownMoves({ decisions, intents }: Records): readonly OwnMove[] {
  const finished = new Set(decisions.map(({ id }) => id));
  const recorded = decisions.flatMap(({ id, ticket, written: { move } }) =>
    move === undefined ? [] : [{ ...move, id, ticket }],
  );
  const unfinished = intents.flatMap(({ id, ticket, move }) =>
    move === undefined || finished.has(id) ? [] : [{ ...move, id, ticket, made: 'unknown' as const }],
  );
  return [...recorded, ...unfinished].sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
}

export const closedByTriage = (records: Records, ticket: string): boolean =>
  ownMoves(records).some((move) => move.ticket === ticket && (move.when === 'solved' || move.when === 'gone'));
