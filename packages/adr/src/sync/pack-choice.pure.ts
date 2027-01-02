import type { AdrCommandSettings } from './adr-settings.types.ts';
import { InvalidCall } from './invalid-call.pure.ts';
import type { ChoiceRecord } from './sync.types.ts';

export function choiceRecords(
  { packs: recorded = [], config }: AdrCommandSettings,
  named: readonly string[],
): ChoiceRecord[] {
  const packs = [...new Set(named)].filter((id) => !recorded.includes(id));
  return packs.length === 0 ? [] : [{ file: config.file, packs, chosen: [...recorded, ...packs] }];
}

export function textWithChoice(
  { config: { file, text = '' }, editConfig }: AdrCommandSettings,
  { chosen }: ChoiceRecord,
): string {
  try {
    return editConfig(text, ['adr', 'packs'], chosen);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new InvalidCall(`${file}: ${reason}. Nothing was changed.`);
  }
}
