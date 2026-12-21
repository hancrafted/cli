import type { Declared } from './choices.types.ts';
import type { Digester } from './digest.types.ts';

export interface Migration {
  readonly declared: Declared;
  readonly lines: readonly string[];
}

export interface Observed {
  readonly currents: ReadonlyMap<string, string | undefined>;
  readonly digest: Digester;
}
