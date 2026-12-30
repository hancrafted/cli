import type { PartConfig } from '../config/config.types.ts';
import { decidedMoves } from '../evidence/decided-moves.pure.ts';
import type { Decided, MoveVerdict } from '../evidence/move.types.ts';
import { moveVerdict } from '../evidence/move-verdict.pure.ts';
import { ownMoves } from '../evidence/own-moves.pure.ts';
import { ticketActs } from '../evidence/ticket-acts.pure.ts';
import { fieldEvidence } from './field-evidence.pure.ts';
import type { History, Judged } from './field-evidence.types.ts';
import { historyOf, judgedOf, proposedAt } from './history.pure.ts';
import type { TicketRead } from './summary.types.ts';
import type { PartVerdict, Verdict } from './verdict.types.ts';
import { partVerdict, verdictOf } from './verdict.pure.ts';
import { versionOf } from './version.pure.ts';

const NOT_READ = 'the tracker was not read';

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

function labelsVerdict({ config, records, ticket, id }: TicketRead, part: PartConfig, index: number) {
  const judged = judgedOf(records, id);
  const decision = judged[index];
  if (decision === undefined || part.moves !== undefined) return undefined;
  if (ticket === undefined) return unknownVerdict(part, decision);
  return knownVerdict(part, historyOf({ config, records, ticket }, judged.slice(0, index), proposedAt(decision)));
}

function verdictsOfFields(given: TicketRead): readonly PartVerdict[] {
  const { config, records, id: ticket } = given;
  return judgedOf(records, ticket).flatMap((decision, index) =>
    Object.entries(config.parts).flatMap(([part, partConfig]) => {
      const verdict = labelsVerdict(given, partConfig, index);
      if (verdict === undefined) return [];
      return [{ decision: decision.id, ticket, part, version: versionOf(decision), time: decision.time, verdict }];
    }),
  );
}

function verdictOfMove({ config, records, ticket, events }: TicketRead, decided: Decided): MoveVerdict {
  if (ticket === undefined || events === undefined) return { verdict: 'unknown', why: NOT_READ };
  const acts = ticketActs({ config, ticket, events, moves: ownMoves(records) });
  return moveVerdict({ config, acts, decided });
}

function verdictsOfMoves(given: TicketRead): readonly PartVerdict[] {
  const { config, records, id: ticket } = given;
  return decidedMoves(records, ticket).flatMap((decided) =>
    Object.entries(config.parts).flatMap(([part, { moves = [] }]) => {
      if (!moves.includes(decided.to)) return [];
      const { id: decision, version, time } = decided;
      return [{ decision, ticket, part, version, time, ...verdictOfMove(given, decided) }];
    }),
  );
}

export const ticketVerdicts = (given: TicketRead): readonly PartVerdict[] =>
  [...verdictsOfFields(given), ...verdictsOfMoves(given)].sort(
    (left, right) => Date.parse(left.time) - Date.parse(right.time),
  );
