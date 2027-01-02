import type { ConfigSection } from '@hancrafted/kernel';

import { checkModules } from '../foundation/lib/config/module-sections.pure.ts';
import type { MarkdownSettings } from './lib/run/config-reading.types.ts';
import { CONFIG_MODULES } from './module-set.ts';

export const MARKDOWN_SECTION: ConfigSection<'markdown', MarkdownSettings | undefined> = {
  name: 'markdown',
  defaults: undefined,
  check: (merged) => (merged === undefined ? { value: undefined, faults: [] } : checkModules(merged, CONFIG_MODULES)),
};
