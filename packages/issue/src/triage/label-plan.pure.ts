import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import type { LabelsBefore } from '../record/set-labels.types.ts';
import { hasLabel, labelsOfChoices, labelsOfField, NONE, sameLabels } from './field-labels.pure.ts';
import type { Choice, Proposal } from './proposal.types.ts';
import { triageMay } from './write-right.pure.ts';
import type { FieldLabels, LabelPlan, LabelState } from './write.types.ts';

interface Given {
  readonly proposal: Proposal;
  readonly labels: readonly string[];
  readonly before: LabelsBefore;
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

export const settableLabels = (config: TriageConfig): readonly string[] =>
  Object.entries(config.fields)
    .filter(([name]) => mayLabel(config, name))
    .flatMap(([, { labelPrefix = '', values }]) => Object.keys(values).map((value) => `${labelPrefix}${value}`));

interface Seen {
  readonly proposed: readonly string[];
  readonly kept: readonly string[];
  readonly removed: readonly string[];
  readonly perhapsRemoved: readonly string[];
  readonly ours: readonly string[];
}

function touchedState({ proposed, kept, removed, perhapsRemoved, ours }: Seen): LabelState | undefined {
  if (kept.length > 0 && sameLabels(kept, proposed)) return 'present';
  if (removed.length > 0) return 'overruled';
  if (perhapsRemoved.length > 0) return 'unknown';
  if (kept.length === 0) return undefined;
  return kept.every((label) => hasLabel(ours, label)) ? 'earlier' : 'overruled';
}

function seenOf({ labels, before }: Given, { field, choices }: Field): Seen {
  const gone = (set: readonly string[]) => labelsOfField(field, set).filter((label) => !hasLabel(labels, label));
  return {
    proposed: labelsOfChoices(field, choices),
    kept: labelsOfField(field, labels),
    removed: gone(before.set),
    perhapsRemoved: gone(before.perhapsSet),
    ours: [...before.set, ...before.perhapsSet],
  };
}

function untouchedState(config: TriageConfig, name: string, proposed: readonly string[]): LabelState {
  if (proposed.length === 0) return 'none';
  return mayLabel(config, name) ? 'add' : 'shown';
}

function fieldPlan(config: TriageConfig, given: Given, asked: Field): FieldLabels {
  const seen = seenOf(given, asked);
  const { proposed, kept } = seen;
  const answered = proposed.length > 0 || asked.choices.some(({ value }) => value === NONE);
  const touched = answered ? touchedState(seen) : 'none';
  return { field: asked.name, proposed, kept, state: touched ?? untouchedState(config, asked.name, proposed) };
}

export function planLabels(config: TriageConfig, given: Given): LabelPlan {
  const fields = Object.entries(config.fields).map(([name, field]) =>
    fieldPlan(config, given, { name, field, choices: given.proposal.fields[name] ?? [] }),
  );
  return { add: fields.filter(({ state }) => state === 'add').flatMap(({ proposed }) => proposed), fields };
}
