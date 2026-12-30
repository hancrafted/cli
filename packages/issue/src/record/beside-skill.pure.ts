import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import type { SkillActs } from '../ticket/skill-comment.types.ts';
import { hasLabel, labelsOfField } from '../triage/field-labels.pure.ts';
import type { FieldEvidence, Verdict } from './verdict.types.ts';

export const BY_THE_SKILL = 'the skill triage-ticket set or removed a label';

interface Judged {
  readonly field: FieldConfig;
  readonly evidence: FieldEvidence;
  readonly types: readonly string[];
  readonly skill: SkillActs;
}

const anyIn = (labels: readonly string[], wanted: readonly string[]): boolean =>
  wanted.some((label) => hasLabel(labels, label));

const without = (labels: readonly string[], others: readonly string[]): readonly string[] =>
  labels.filter((label) => !hasLabel(others, label));

const isLabelOf = ({ fields }: TriageConfig, label: string): boolean =>
  Object.values(fields).some((field) => labelsOfField(field, [label]).length > 0);

export function actsKnownTo(config: TriageConfig, skill: SkillActs): SkillActs {
  const named = [...skill.said.set, ...skill.said.removed];
  return { ...skill, isUnreadable: skill.isUnreadable || !named.every((label) => isLabelOf(config, label)) };
}

function isConfirmedBySkill({ field, evidence: { present }, types, skill: { said, isUnreadable } }: Judged): boolean {
  const removed = without(labelsOfField(field, said.removed), present);
  const decidedBy = present.length === 0 ? types : present;
  return isUnreadable || removed.length > 0 || anyIn(said.set, decidedBy);
}

function isOverruledBySkill({ evidence, skill: { trusted } }: Judged): boolean {
  const { gone, present, proposed, ours } = evidence;
  const setBySkillAndGone = without(proposed, present).filter((label) => hasLabel(trusted.set, label));
  const takenByAPerson = without([...gone, ...setBySkillAndGone], trusted.removed);
  const chosenByAPerson = without(present, [...trusted.set, ...ours, ...proposed]);
  if (takenByAPerson.length > 0 || chosenByAPerson.length > 0) return false;
  return anyIn(trusted.removed, without([...gone, ...proposed], present)) || anyIn(trusted.set, present);
}

export function isBySkill(verdict: Verdict, judged: Judged): boolean {
  if (verdict === 'confirmed') return isConfirmedBySkill(judged);
  return verdict === 'overruled' && isOverruledBySkill(judged);
}
