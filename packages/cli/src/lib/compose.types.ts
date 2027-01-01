import type { EvalsConfig } from '@hancrafted/evals';

import type { HandedConfig } from './project-config.types.ts';

export interface CallSettings {
  readonly evals?: EvalsConfig | undefined;
  readonly markdown?: HandedConfig | undefined;
  readonly mayStamp?: boolean;
}
