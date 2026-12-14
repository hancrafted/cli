import type { Digester } from './digest.types.ts';
import type { Recorded } from './manifest.types.ts';

export interface Basis {
  readonly base: Recorded | undefined;
  readonly digest: Digester;
}
