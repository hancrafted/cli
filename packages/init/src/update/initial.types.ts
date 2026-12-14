import type { Digester } from './digest.types.ts';
import type { LabelsRecord } from './manifest.types.ts';
import type { Part } from './part.types.ts';

export interface Recording {
  readonly parts: readonly Part[];
  readonly writer: string;
  readonly digest: Digester;
  readonly labels?: LabelsRecord;
}
