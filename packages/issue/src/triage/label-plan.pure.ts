import type { TriageConfig } from '../config/config.types.ts';
import { fieldEvidence } from '../record/field-evidence.pure.ts';
import type { History } from '../record/field-evidence.types.ts';
import { verdictOf } from '../record/verdict.pure.ts';
import type { FieldEvidence } from '../record/verdict.types.ts';
import { sameLabels } from './field-labels.pure.ts';
import { triageMay } from './write-right.pure.ts';
import type { FieldLabels, LabelPlan, LabelState } from './write.types.ts';

const mayLabel = (config: TriageConfig, name: string): boolean =>
  Object.values(config.parts).some(
    (part) => part.fields?.includes(name) === true && triageMay(config, part, { kind: 'labels' }) === 'write',
  );

export const settableLabels = (config: TriageConfig): readonly string[] =>
  Object.entries(config.fields)
    .filter(([name]) => mayLabel(config, name))
    .flatMap(([, { labelPrefix = '', values }]) => Object.keys(values).map((value) => `${labelPrefix}${value}`));

function untouchedState(config: TriageConfig, name: string, proposed: readonly string[]): LabelState {
  if (proposed.length === 0) return 'none';
  return mayLabel(config, name) ? 'add' : 'shown';
}

function stateOf(config: TriageConfig, name: string, evidence: FieldEvidence): LabelState {
  const { proposed, present } = evidence;
  const verdict = verdictOf(evidence);
  if (verdict === undefined) return 'none';
  if (verdict === 'overruled' || verdict === 'unknown') return verdict;
  if (present.length === 0) return untouchedState(config, name, proposed);
  return sameLabels(present, proposed) ? 'present' : 'earlier';
}

export function planLabels(history: History): LabelPlan {
  const { config } = history;
  const fields = Object.entries(config.fields).map(([name, field]): FieldLabels => {
    const evidence = fieldEvidence(history, { name, field });
    return {
      field: name,
      proposed: evidence.proposed,
      kept: evidence.present,
      state: stateOf(config, name, evidence),
    };
  });
  return { add: fields.filter(({ state }) => state === 'add').flatMap(({ proposed }) => proposed), fields };
}
