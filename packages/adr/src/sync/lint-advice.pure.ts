import type { UsableLintConfig } from './lint-config.types.ts';

const PLACE_IN_SCRIPT = ', in the object that it exports';
const PLACE_IN_VITE_CONFIG = ', in its object "lint"';
const MERGE = 'Where a key is there already, add to its value; where a rule is there already, replace its value:';

function placeIn({ kind, file }: UsableLintConfig): string {
  if (kind !== 'script') return '';
  return file.startsWith('vite.') ? PLACE_IN_VITE_CONFIG : PLACE_IN_SCRIPT;
}

export const block = (entries: unknown): string => JSON.stringify(entries, null, 2);

export const addEntries = (config: UsableLintConfig, entries: unknown): string =>
  `add these entries to ${config.file}${placeIn(config)}. ${MERGE}\n${block(entries)}`;
