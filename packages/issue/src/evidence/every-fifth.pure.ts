import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import { partOfMove } from './move-plan.pure.ts';
import { ownMoves } from './own-moves.pure.ts';

const EVERY = 5;

export function ticketsToLookAt(config: TriageConfig, records: Records): ReadonlySet<string> {
  const made = ownMoves(records).filter(({ when, made: how, to, at }) => {
    const since = config.parts[partOfMove(config, to) ?? '']?.since;
    return when === 'ready' && how === true && since !== undefined && Date.parse(at) >= Date.parse(since);
  });
  const tickets = [...new Set(made.map(({ ticket }) => ticket))];
  return new Set(tickets.filter((_, index) => index % EVERY === EVERY - 1));
}
