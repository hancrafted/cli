import type { FieldConfig } from '../config/config.types.ts';
import { hasLabel, labelsOfChoices, labelsOfField, NONE, sameLabels } from '../triage/field-labels.pure.ts';
import { notWaiting } from '../triage/judge-run.pure.ts';
import type { History, Proposed } from './field-evidence.types.ts';
import { labelsBefore } from './set-labels.pure.ts';
import type { FieldEvidence } from './verdict.types.ts';

interface Named {
  readonly name: string;
  readonly field: FieldConfig;
}

const NEVER = Number.NEGATIVE_INFINITY;

const choicesIn = ({ proposal }: Proposed, name: string) => proposal.fields[name] ?? [];

function agreedAt({ ticket, earlier, current }: History, { name, field }: Named): number {
  const present = labelsOfField(field, ticket.labels);
  const agrees = (each: Proposed): boolean =>
    each.proposal.fields[name] !== undefined && sameLabels(labelsOfChoices(field, choicesIn(each, name)), present);
  return [...earlier, current].findLast(agrees)?.at ?? NEVER;
}

function goneLabels(history: History, named: Named): Pick<FieldEvidence, 'gone' | 'perhapsGone'> {
  const { ticket, set, current } = history;
  const proposed = labelsOfChoices(named.field, choicesIn(current, named.name));
  if (proposed.length === 0) return { gone: [], perhapsGone: [] };
  const from = agreedAt(history, named);
  const before = set.filter(({ at }) => at <= current.at);
  const inQuestion = [...proposed, ...before.filter(({ at }) => at >= from).flatMap(({ labels }) => labels)];
  const setLater = set.filter(({ at }) => at > current.at).flatMap(({ labels }) => labels);
  const wasRemoved = (label: string): boolean => !hasLabel(ticket.labels, label) || hasLabel(setLater, label);
  const gone = (labels: readonly string[]): readonly string[] =>
    labelsOfField(named.field, labels).filter((label) => wasRemoved(label) && hasLabel(inQuestion, label));
  const { set: surely, perhapsSet } = labelsBefore(before);
  return { gone: gone(surely), perhapsGone: gone(perhapsSet) };
}

export function fieldEvidence(history: History, named: Named): FieldEvidence {
  const { config, ticket, set, current, movedByTriage } = history;
  const { name, field } = named;
  const choices = choicesIn(current, name);
  const { type } = config.fields;
  return {
    proposed: labelsOfChoices(field, choices),
    none: choices.some(({ value }) => value === NONE),
    ours: labelsOfField(
      field,
      set.flatMap(({ labels }) => labels),
    ),
    ...goneLabels(history, named),
    present: labelsOfField(field, ticket.labels),
    left: !movedByTriage && notWaiting(ticket, config) !== undefined,
    typed: type === undefined || labelsOfField(type, ticket.labels).length > 0,
  };
}
