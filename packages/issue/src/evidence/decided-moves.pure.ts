import type { ProposedDecision } from '../record/field-evidence.types.ts';
import type { Records } from '../record/decision.types.ts';
import { judgedOf } from '../record/history.pure.ts';
import { versionOf } from '../record/version.pure.ts';
import { firstTime, secondOf } from './landing.pure.ts';
import type { Decided, MoveTarget } from './move.types.ts';
import { newestNotes, notesWithoutDecision } from './own-moves.pure.ts';

const startOf = ({ time, milliseconds }: ProposedDecision): number => secondOf(Date.parse(time) - milliseconds);

export function decidedMoves(records: Records, ticket: string): readonly Decided[] {
  const notes = new Map<string, MoveTarget>(newestNotes(records).map(({ id, move }) => [id, move]));
  const recorded = judgedOf(records, ticket).flatMap((decision) => {
    const { id, time, finding, written } = decision;
    if (finding === undefined) return [];
    const target = written.move ?? notes.get(id);
    const from = target === undefined ? startOf(decision) : firstTime(target);
    return [{ id, time, version: versionOf(decision), to: finding.state, from, move: written.move }];
  });
  const unfinished = notesWithoutDecision(records).flatMap(({ id, time, ticket: on, move }) => {
    if (on !== ticket) return [];
    const { version, begun, to } = move;
    const made = begun === true ? { move: { ...move, made: 'unknown' as const } } : {};
    return [{ id, time, version, to, from: firstTime(move), ...made }];
  });
  return [...recorded, ...unfinished].sort((left, right) => Date.parse(left.time) - Date.parse(right.time));
}
