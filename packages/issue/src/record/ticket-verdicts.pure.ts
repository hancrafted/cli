import type { FieldConfig, PartConfig, TriageConfig } from '../config/config.types.ts';
import { decidedMoves } from '../evidence/decided-moves.pure.ts';
import type { Decided, MoveVerdict } from '../evidence/move.types.ts';
import { moveVerdict } from '../evidence/move-verdict.pure.ts';
import { ownMoves } from '../evidence/own-moves.pure.ts';
import { ticketActs } from '../evidence/ticket-acts.pure.ts';
import { hasLabel } from '../triage/field-labels.pure.ts';
import { fieldEvidence } from './field-evidence.pure.ts';
import type { History, ProposedDecision } from './field-evidence.types.ts';
import { historyOf, judgedOf, proposedAt } from './history.pure.ts';
import type { TicketRead } from './summary.types.ts';
import type { PartVerdict, Verdict } from './verdict.types.ts';
import { partVerdict, verdictOf } from './verdict.pure.ts';
import { versionOf } from './version.pure.ts';

const NOT_READ = 'the tracker was not read';

const unknownVerdict = ({ fields = [] }: PartConfig, { proposal }: ProposedDecision): Verdict | undefined =>
  fields.some((name) => (proposal.fields[name]?.length ?? 0) > 0) ? 'unknown' : undefined;

type Judgement = Pick<PartVerdict, 'verdict' | 'fields'>;

function knownVerdict({ fields = [] }: PartConfig, history: History): Judgement | undefined {
  const each = fields.flatMap((name) => {
    const field = history.config.fields[name];
    const verdict = field === undefined ? undefined : verdictOf(fieldEvidence(history, { name, field }));
    return verdict === undefined ? [] : [[name, verdict] as const];
  });
  const verdict = partVerdict(each.map(([, found]) => found));
  return verdict === undefined ? undefined : { verdict, fields: Object.fromEntries(each) };
}

function labelsVerdict({ config, records, ticket, id }: TicketRead, part: PartConfig, index: number) {
  const judged = judgedOf(records, id);
  const decision = judged[index];
  if (decision === undefined || part.transitions !== undefined) return undefined;
  if (ticket !== undefined)
    return knownVerdict(part, historyOf({ config, records, ticket }, judged.slice(0, index), proposedAt(decision)));
  const verdict = unknownVerdict(part, decision);
  return verdict === undefined ? undefined : { verdict };
}

const setsOf = ({ labelPrefix = '', values }: FieldConfig, labels: readonly string[]): boolean =>
  labels.some((label) => Object.keys(values).some((value) => hasLabel([`${labelPrefix}${value}`], label)));

function setAnyOf(
  { fields }: TriageConfig,
  { fields: names = [] }: PartConfig,
  { written }: ProposedDecision,
): boolean {
  if (written.labels === 'unknown') return true;
  const { labels } = written;
  return names.some((name) => fields[name] !== undefined && setsOf(fields[name], labels));
}

function verdictsOfFields(given: TicketRead): readonly PartVerdict[] {
  const { config, records, id: ticket } = given;
  return judgedOf(records, ticket).flatMap((decision, index) =>
    Object.entries(config.parts).flatMap(([part, partConfig]) => {
      const judgement = labelsVerdict(given, partConfig, index);
      if (judgement === undefined) return [];
      const { id, time } = decision;
      const setLabels = setAnyOf(config, partConfig, decision);
      return [{ decision: id, ticket, part, version: versionOf(decision), time, setLabels, ...judgement }];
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
    Object.entries(config.parts).flatMap(([part, { transitions = [] }]) => {
      if (!transitions.includes(decided.to)) return [];
      const { id: decision, version, time } = decided;
      return [{ decision, ticket, part, version, time, ...verdictOfMove(given, decided) }];
    }),
  );
}

export const ticketVerdicts = (given: TicketRead): readonly PartVerdict[] =>
  [...verdictsOfFields(given), ...verdictsOfMoves(given)].sort(
    (left, right) => Date.parse(left.time) - Date.parse(right.time),
  );
