import type { EditedKey, EditedValue } from '@hancrafted/kernel';

import type { JsonValue } from '../plan/plan.types.ts';

export interface ConfigChoice {
  readonly pointer: string;
  readonly value: JsonValue;
}

export interface ConfigEdit {
  readonly key: EditedKey;
  readonly value: EditedValue;
  readonly lines?: string;
}

export interface EditedConfig {
  readonly text: string;
  readonly keys: readonly string[];
}
