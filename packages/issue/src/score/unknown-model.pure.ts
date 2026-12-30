import type { Measured } from './score.types.ts';

const CHOSEN_BY_THE_AGENT_CLI: readonly string[] = [
  'auto',
  'default',
  'best',
  'fable',
  'opus',
  'sonnet',
  'haiku',
  'opusplan',
];

const SIZE_OF_THE_WINDOW = /\[[^\]]*\]$/;

export const isUnknownModel = (model: string | null): boolean =>
  model === null || CHOSEN_BY_THE_AGENT_CLI.includes(model.trim().toLowerCase().replace(SIZE_OF_THE_WINDOW, ''));

export function unknownModelText(model: string | null): string | undefined {
  if (model === null) return 'The model is unknown, because the run named none with --model.';
  if (!isUnknownModel(model)) return undefined;
  return `The model is unknown, because ${JSON.stringify(model)} lets the CLI of the agent choose the model.`;
}

export function modelsText(runs: readonly Measured[]): string | undefined {
  const models = [...new Set(runs.flatMap(({ models: reported = [] }) => reported))].toSorted();
  return models.length === 0 ? undefined : `Models that the agent reported: ${models.join(', ')}.`;
}
