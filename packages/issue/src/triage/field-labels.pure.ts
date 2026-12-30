import type { FieldConfig } from '../config/config.types.ts';
import type { Choice } from './proposal.types.ts';

export const NONE = 'none';

export const labelsOfChoices = ({ labelPrefix = '' }: FieldConfig, choices: readonly Choice[]): readonly string[] =>
  choices.filter(({ value }) => value !== NONE).map(({ value }) => `${labelPrefix}${value}`);

export const hasLabel = (labels: readonly string[], label: string): boolean =>
  labels.some((each) => each.toLowerCase() === label.toLowerCase());

export const sameLabels = (left: readonly string[], right: readonly string[]): boolean =>
  left.every((label) => hasLabel(right, label)) && right.every((label) => hasLabel(left, label));

export const labelsOfField = (
  { labelPrefix = '', values }: FieldConfig,
  labels: readonly string[],
): readonly string[] => {
  const known = Object.keys(values).map((value) => `${labelPrefix}${value}`);
  return labels.filter((label) => hasLabel(known, label));
};
