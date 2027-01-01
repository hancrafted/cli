import type { ParsedNode } from 'yaml';

import type { ConfigFault, ConfigKey } from '../section/section.types.ts';

export interface LocatedFault {
  readonly fault: ConfigFault;
  readonly line: number;
}

export type ConfigValues = Readonly<Record<string, unknown>>;

export interface ConfigDocument {
  readonly kind: 'parsed';
  readonly values: ConfigValues;
  readonly root: ParsedNode | null;
  readonly lineOf: (key: ConfigKey) => number;
}

export interface BrokenDocument {
  readonly kind: 'broken';
  readonly faults: readonly LocatedFault[];
}
