import { hasLabel } from '../triage/field-labels.pure.ts';
import type { Records } from './decision.types.ts';
import type { LabelsBefore, SetLabels } from './set-labels.types.ts';

export function setLabelsOf({ decisions, intents }: Records, ticket: string): readonly SetLabels[] {
  const known = decisions.flatMap(({ id, time, ticket: of, written: { labels } }) =>
    of === ticket && labels !== 'unknown' ? [{ id, at: Date.parse(time), labels, certain: true }] : [],
  );
  const open = intents.filter((intent) => intent.ticket === ticket && !known.some(({ id }) => id === intent.id));
  return [
    ...known.map(({ at, labels, certain }) => ({ at, labels, certain })),
    ...open.map(({ time, labels }) => ({ at: Date.parse(time), labels, certain: false })),
  ];
}

export function labelsBefore(history: readonly SetLabels[]): LabelsBefore {
  const labelsThat = (certain: boolean): readonly string[] => [
    ...new Set(history.filter((each) => each.certain === certain).flatMap(({ labels }) => labels)),
  ];
  const set = labelsThat(true);
  return { set, perhapsSet: labelsThat(false).filter((label) => !hasLabel(set, label)) };
}
