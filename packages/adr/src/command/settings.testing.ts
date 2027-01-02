import type { AbsolutePath } from '@hancrafted/kernel';

import type { AdrCommandSettings } from '../sync/adr-settings.types.ts';

const FILE = 'hancrafted.config.yaml';

export const settingsWith = (packs?: readonly string[], text?: string): AdrCommandSettings => ({
  packs,
  config: { file: FILE, path: `/project/${FILE}` as AbsolutePath, text },
  editConfig: (before, key, value) => `${before}${key.join('.')}: ${[value].flat().join(', ')}\n`,
});
