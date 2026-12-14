import type { ForceSpec } from './args.types.ts';
import type { Decision } from './decide.types.ts';
import type { Digester } from './digest.types.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { Digest, Part, PartKey } from './part.types.ts';

export interface Entry {
  readonly part: Part;
  readonly decision: Decision;
  readonly current: string | undefined;
  readonly recorded: Recorded | undefined;
}

export interface Reconciling {
  readonly parts: readonly Part[];
  readonly currents: ReadonlyMap<string, string | undefined>;
  readonly manifest: Manifest;
  readonly force: ForceSpec;
  readonly keep: readonly string[];
  readonly digest: Digester;
  readonly rewrite: readonly PartKey[];
  readonly trees: ReadonlyMap<string, Digest | undefined>;
}
