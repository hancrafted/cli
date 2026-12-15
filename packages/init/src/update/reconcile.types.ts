import type { ForceSpec } from './args.types.ts';
import type { Decision } from './decide.types.ts';
import type { Digester } from './digest.types.ts';
import type { Manifest, Recorded } from './manifest.types.ts';
import type { Part, PartKey } from './part.types.ts';
import type { Reshaped } from './reshaped.types.ts';

export interface Entry {
  readonly part: Part;
  readonly decision: Decision;
  readonly current: string | undefined;
  readonly recorded: Recorded | undefined;
  readonly reshaped?: Reshaped;
}

export interface Reconciling {
  readonly parts: readonly Part[];
  readonly currents: ReadonlyMap<string, string | undefined>;
  readonly manifest: Manifest;
  readonly force: ForceSpec;
  readonly keep: readonly string[];
  readonly digest: Digester;
  readonly rewrite: readonly PartKey[];
  readonly reshaped: ReadonlyMap<PartKey, Reshaped>;
}
