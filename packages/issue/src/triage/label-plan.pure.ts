import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import { hasLabel, labelsOfChoices, labelsOfField, NONE, sameLabels } from './field-labels.pure.ts';
import type { Choice, Proposal } from './proposal.types.ts';
import { triageMay } from './write-right.pure.ts';
import type { FieldLabels, LabelPlan, LabelState } from './write.types.ts';

interface Given {
  readonly proposal: Proposal;
  readonly labels: readonly string[];
  readonly setBefore: readonly string[];
}

interface Field {
  readonly name: string;
  readonly field: FieldConfig;
  readonly choices: readonly Choice[];
}

const mayLabel = (config: TriageConfig, name: string): boolean =>
  Object.values(config.parts).some(
    (part) => part.fields?.includes(name) === true && triageMay(config, part, { kind: 'labels' }) === 'write',
  );

interface Seen {
  readonly proposed: readonly string[];
  readonly kept: readonly string[];
  readonly removed: readonly string[];
  readonly may: boolean;
}

function stateOf({ proposed, kept, removed, may }: Seen): LabelState {
  if (removed.length > 0) return 'overruled';
  if (kept.length > 0) return sameLabels(kept, proposed) ? 'present' : 'overruled';
  if (proposed.length === 0) return 'none';
  return may ? 'add' : 'shown';
}

function fieldPlan(config: TriageConfig, { labels, setBefore }: Given, { name, field, choices }: Field): FieldLabels {
  const proposed = labelsOfChoices(field, choices);
  const kept = labelsOfField(field, labels);
  const removed = labelsOfField(field, setBefore).filter((label) => !hasLabel(labels, label));
  const answered = proposed.length > 0 || choices.some(({ value }) => value === NONE);
  const state = answered ? stateOf({ proposed, kept, removed, may: mayLabel(config, name) }) : 'none';
  return { field: name, proposed, kept, state };
}

export function planLabels(config: TriageConfig, given: Given): LabelPlan {
  const fields = Object.entries(config.fields).map(([name, field]) =>
    fieldPlan(config, given, { name, field, choices: given.proposal.fields[name] ?? [] }),
  );
  return { add: fields.filter(({ state }) => state === 'add').flatMap(({ proposed }) => proposed), fields };
}
