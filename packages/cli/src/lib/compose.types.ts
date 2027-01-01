import type { HandedConfig } from './project-config.types.ts';

export interface CallSettings {
  readonly markdown?: HandedConfig | undefined;
  readonly mayStamp?: boolean;
}
