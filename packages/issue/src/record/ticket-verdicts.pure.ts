import type { PartConfig } from '../config/config.types.ts';
import { moveVerdict } from '../evidence/move-verdict.pure.ts';
import { ownMoves } from '../evidence/own-moves.pure.ts';
import { fieldEvidence } from './field-evidence.pure.ts';
import type { History, Judged } from './field-evidence.types.ts';
import { historyOf, judgedOf, proposedAt } from './history.pure.ts';
import type { TicketRead } from './summary.types.ts';
import type { PartVerdict, Verdict, Version } from './verdict.types.ts';
import { partVerdict, verdictOf } from './verdict.pure.ts';

const unknownVerdict = ({ fields = [] }: PartConfig, { proposal }: Judged): Verdict | undefined =>
  fields.some((name) => (proposal.fields[name]?.length ?? 0) > 0) ? 'unknown' : undefined;

function knownVerdict({ fields = [] }: PartConfig, history: History): Verdict | undefined {
  return partVerdict(
    fields.map((name) => {
      const field = history.config.fields[name];
      return field === undefined ? undefined : verdictOf(fieldEvidence(history, { name, field }));
    }),
  );
}

function movedVerdict(given: TicketRead, part: PartConfig, decision: Judged): Verdict | undefined {
  const { config, records, ticket, events } = given;
  const state = decision.finding?.state;
  if (state === undefined || part.moves?.includes(state) !== true) return undefined;
  if (ticket === undefined || events === undefined) return 'unknown';
  const moves = ownMoves(records).filter((move) => move.ticket === ticket.id);
  return moveVerdict({ config, decision, ticket, events, moves });
}

function verdictOn(given: TicketRead, part: PartConfig, index: number): Verdict | undefined {
  const { config, records, ticket, id } = given;
  const judged = judgedOf(records, id);
  const decision = judged[index];
  if (decision === undefined) return undefined;
  if (part.moves !== undefined) return movedVerdict(given, part, decision);
  if (ticket === undefined) return unknownVerdict(part, decision);
  return knownVerdict(part, historyOf({ config, records, ticket }, judged.slice(0, index), proposedAt(decision)));
}

const versionOf = ({ agent, model, effort, skillHash, configHash, fieldsHash }: Judged): Version => ({
  ...{ agent, model, effort, skillHash, configHash, fieldsHash },
});

export function ticketVerdicts(given: TicketRead): readonly PartVerdict[] {
  const { config, records, id: ticket } = given;
  return judgedOf(records, ticket).flatMap((decision, index) =>
    Object.entries(config.parts).flatMap(([part, partConfig]) => {
      const verdict = verdictOn(given, partConfig, index);
      if (verdict === undefined) return [];
      return [{ decision: decision.id, ticket, part, version: versionOf(decision), time: decision.time, verdict }];
    }),
  );
}
