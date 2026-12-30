import type { FieldConfig, PartConfig, TriageConfig } from '../config/config.types.ts';
import { decidedMoves } from '../evidence/decided-moves.pure.ts';
import type { Decided, MoveVerdict } from '../evidence/move.types.ts';
import { moveVerdict } from '../evidence/move-verdict.pure.ts';
import { ownMoves } from '../evidence/own-moves.pure.ts';
import { ticketActs } from '../evidence/ticket-acts.pure.ts';
import { hasLabel, labelsOfField } from '../triage/field-labels.pure.ts';
import { NO_SKILL_ACTS } from '../ticket/skill-comment.pure.ts';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import { actsKnownTo, BY_THE_SKILL, isBySkill } from './beside-skill.pure.ts';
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

type Judgement = Pick<PartVerdict, 'verdict' | 'fields' | 'why'>;

function verdictInField(name: string, history: History, skill: SkillActs) {
  const { config, ticket } = history;
  const field = config.fields[name];
  if (field === undefined) return undefined;
  const evidence = fieldEvidence(history, { name, field });
  const verdict = verdictOf(evidence);
  if (verdict === undefined) return undefined;
  const { type } = config.fields;
  const types = type === undefined ? [] : labelsOfField(type, ticket.labels);
  const bySkill = isBySkill(verdict, { field, evidence, types, skill });
  return { name, bySkill, verdict: bySkill ? ('unknown' as const) : verdict };
}

function knownVerdict({ fields = [] }: PartConfig, history: History, skill: SkillActs): Judgement | undefined {
  const each = fields.flatMap((name) => verdictInField(name, history, skill) ?? []);
  const verdict = partVerdict(each.map((found) => found.verdict));
  if (verdict === undefined) return undefined;
  const why = verdict === 'unknown' && each.some(({ bySkill }) => bySkill) ? { why: BY_THE_SKILL } : {};
  return { verdict, ...why, fields: Object.fromEntries(each.map(({ name, verdict: found }) => [name, found])) };
}

function labelsVerdict(given: TicketRead, part: PartConfig, index: number): Judgement | undefined {
  const { config, records, ticket, id, skill = NO_SKILL_ACTS } = given;
  const judged = judgedOf(records, id);
  const decision = judged[index];
  if (decision === undefined || part.transitions !== undefined) return undefined;
  if (ticket !== undefined) {
    const history = historyOf({ config, records, ticket }, judged.slice(0, index), proposedAt(decision));
    return knownVerdict(part, history, actsKnownTo(config, skill));
  }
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
