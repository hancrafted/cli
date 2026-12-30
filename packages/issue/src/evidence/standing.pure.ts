import type { TriageConfig } from '../config/config.types.ts';
import type { Records } from '../record/decision.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { ownMoves } from './own-moves.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly ticket: TicketState;
}

export function standsMovedByTriage({ config, records, ticket }: Given): boolean {
  const move = ownMoves(records).findLast((each) => each.ticket === ticket.id);
  if (move === undefined) return false;
  const state = config.states[move.to];
  return state?.closeAs === undefined ? hasLabel(ticket.labels, state?.label ?? '') : !ticket.open;
}
