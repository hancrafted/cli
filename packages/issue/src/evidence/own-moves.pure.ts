import type { Intent, Records } from '../record/decision.types.ts';
import { timeOfMove } from './landing.pure.ts';
import type { NotedMove, OwnMove } from './move.types.ts';

interface Note extends Intent {
  readonly move: NotedMove;
}

const isNote = (intent: Intent): intent is Note => intent.move !== undefined;

const isBegun = ({ move }: Note): boolean => move.begun === true;

export function newestNotes({ intents }: Records): readonly Note[] {
  const notes = intents.filter(isNote);
  const begun = notes.filter(isBegun);
  const isAgain = new Set(begun.map(({ id }) => id));
  return [...notes.filter(({ id }) => !isAgain.has(id)), ...begun];
}

export function notesWithoutDecision(records: Records): readonly Note[] {
  const finished = new Set(records.decisions.map(({ id }) => id));
  return newestNotes(records).filter(({ id }) => !finished.has(id));
}

export function ownMoves(records: Records): readonly OwnMove[] {
  const recorded = records.decisions.flatMap(({ id, ticket, written: { move } }) =>
    move === undefined ? [] : [{ ...move, id, ticket }],
  );
  const unfinished = notesWithoutDecision(records)
    .filter(isBegun)
    .map(({ id, ticket, move }) => ({ ...move, id, ticket, made: 'unknown' as const }));
  return [...recorded, ...unfinished].sort((left, right) => timeOfMove(left) - timeOfMove(right));
}

export const closedByTriage = (records: Records, ticket: string): boolean =>
  ownMoves(records).some((move) => move.ticket === ticket && (move.guard === 'solved' || move.guard === 'gone'));
