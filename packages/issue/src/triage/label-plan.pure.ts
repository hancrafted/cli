import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import type { TicketState } from '../ticket/ticket.types.ts';
import { labelsOfChoices, labelsOfField, sameLabels } from './field-labels.pure.ts';
import type { Proposal } from './proposal.types.ts';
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

function stateOf(config: TriageConfig, name: string, { proposed, kept }: Omit<FieldLabels, 'state'>): LabelState {
  if (kept.length > 0) return sameLabels(kept, proposed) ? 'present' : 'kept';
  if (proposed.length === 0) return 'none';
  return mayLabel(config, name) ? 'add' : 'shown';
}

export function planLabels(config: TriageConfig, ticket: TicketState, proposal: Proposal): LabelPlan {
  const planned = (name: string, field: FieldConfig): FieldLabels => {
    const proposed = labelsOfChoices(field, proposal.fields[name] ?? []);
    const labels = { field: name, proposed, kept: labelsOfField(field, ticket.labels) };
    return { ...labels, state: stateOf(config, name, labels) };
  };
  const fields = Object.entries(config.fields).map(([name, field]) => planned(name, field));
  return { add: fields.filter(({ state }) => state === 'add').flatMap(({ proposed }) => proposed), fields };
}
