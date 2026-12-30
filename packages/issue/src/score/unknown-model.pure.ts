import type { Measured } from './score.types.ts';

const LEAVE_THE_CHOICE_OPEN: readonly string[] = ['latest', 'auto', 'default'];

const IN_BRACKETS = /\[[^\]]*\]?/g;

const NO_LETTERS = /[^a-z]+/;

function namesOneModel(model: string): boolean {
  const name = model.normalize('NFKC').toLowerCase();
  const isOpen = name.split(NO_LETTERS).some((part) => LEAVE_THE_CHOICE_OPEN.includes(part));
  return !isOpen && /\d/.test(name.replaceAll(IN_BRACKETS, ''));
}

export const isUnknownModel = (model: string | null): boolean => model === null || !namesOneModel(model);

export function unknownModelText(model: string | null): string | undefined {
  if (model === null) return 'The model is unknown, because the run named none with --model.';
  if (!isUnknownModel(model)) return undefined;
  return `The model is unknown, because ${JSON.stringify(model)} lets the CLI of the agent choose the model.`;
}

export function modelsText(runs: readonly Measured[]): string | undefined {
  const models = [...new Set(runs.flatMap(({ models: reported = [] }) => reported))].toSorted();
  return models.length === 0 ? undefined : `Models that the agent reported: ${models.join(', ')}.`;
}
