import { standsMovedByTriage } from '../evidence/standing.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import type { Decision, Records } from './decision.types.ts';
import type { History, Judged, Proposed } from './field-evidence.types.ts';
import { setLabelsOf } from './set-labels.pure.ts';

interface Given {
  readonly config: TriageConfig;
  readonly records: Records;
  readonly ticket: TicketState;
}

const isJudged = (decision: Decision): decision is Judged =>
  decision.proposal !== undefined && decision.kind !== 'dropped';

export const judgedOf = ({ decisions }: Records, ticket: string): readonly Judged[] =>
  decisions.filter((decision) => decision.ticket === ticket).filter(isJudged);

export const proposedAt = ({ time, proposal }: Judged): Proposed => ({ at: Date.parse(time), proposal });

export const historyOf = (
  { config, records, ticket }: Given,
  earlier: readonly Judged[],
  current: Proposed,
): History => ({
  config,
  ticket,
  set: setLabelsOf(records, ticket.id),
  earlier: earlier.map(proposedAt),
  current,
  movedByTriage: standsMovedByTriage({ config, records, ticket }),
});
