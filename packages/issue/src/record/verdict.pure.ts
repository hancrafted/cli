import { hasLabel, sameLabels } from '../triage/field-labels.pure.ts';
import type { FieldEvidence, Verdict } from './verdict.types.ts';

function noneVerdict({ present, left, typed }: FieldEvidence): Verdict {
  if (present.length > 0) return 'overruled';
  return left && typed ? 'confirmed' : 'open';
}

function labelVerdict({ proposed, set, present, left }: FieldEvidence): Verdict {
  if (present.length === 0) return 'open';
  if (!sameLabels(present, proposed)) return 'overruled';
  return set.length > 0 && !left ? 'open' : 'confirmed';
}

export function verdictOf(evidence: FieldEvidence): Verdict | undefined {
  const { proposed, none, set, present } = evidence;
  if (set.some((label) => !hasLabel(present, label))) return 'overruled';
  if (none) return noneVerdict(evidence);
  return proposed.length === 0 ? undefined : labelVerdict(evidence);
}

const WEAKEST_FIRST: readonly Verdict[] = ['overruled', 'open', 'confirmed'];

export const partVerdict = (verdicts: readonly (Verdict | undefined)[]): Verdict | undefined =>
  WEAKEST_FIRST.find((verdict) => verdicts.includes(verdict));
