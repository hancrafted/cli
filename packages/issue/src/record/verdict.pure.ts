import { hasLabel, sameLabels } from '../triage/field-labels.pure.ts';
import type { FieldEvidence, Verdict } from './verdict.types.ts';

function absentVerdict({ none, left, typed }: FieldEvidence): Verdict {
  return none && left && typed ? 'confirmed' : 'open';
}

function presentVerdict({ proposed, ours, present, left }: FieldEvidence): Verdict {
  if (!left && present.every((label) => hasLabel(ours, label))) return 'open';
  return sameLabels(present, proposed) ? 'confirmed' : 'overruled';
}

export function verdictOf(evidence: FieldEvidence): Verdict | undefined {
  const { proposed, none, gone, perhapsGone, present } = evidence;
  if (gone.length > 0) return 'overruled';
  if (perhapsGone.length > 0) return 'unknown';
  if (proposed.length === 0 && !none) return undefined;
  return present.length === 0 ? absentVerdict(evidence) : presentVerdict(evidence);
}

const WEAKEST_FIRST: readonly Verdict[] = ['overruled', 'unknown', 'open', 'confirmed'];

export const partVerdict = (verdicts: readonly (Verdict | undefined)[]): Verdict | undefined =>
  WEAKEST_FIRST.find((verdict) => verdicts.includes(verdict));
