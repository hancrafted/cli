import type { Digester } from './digest.types.ts';
import type { Digest, Part } from './part.types.ts';

export interface Recording {
  readonly parts: readonly Part[];
  readonly writer: string;
  readonly digest: Digester;
  readonly trees?: ReadonlyMap<string, Digest | undefined>;
  readonly labels?: Digest;
}
