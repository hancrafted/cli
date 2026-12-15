import type { Digester } from './digest.types.ts';
import type { Recorded } from './manifest.types.ts';

export type Force = 'off' | 'all' | 'named';

export type Provenance = 'absent' | 'ours' | 'theirs' | 'unknown';

export type Decision =
  | { readonly do: 'none' }
  | { readonly do: 'create' | 'replace' | 'delete' }
  | { readonly do: 'conflict'; readonly why: 'edited' | 'deleted' | 'unknown' | 'reshaped' }
  | { readonly do: 'offer' }
  | { readonly do: 'leave' };

export interface Observed {
  readonly current: string | undefined;
  readonly base: Recorded | undefined;
  readonly force: Force;
  readonly digest: Digester;
}
