import type { Label } from '../plan/plan.types.ts';
import type { Effect } from './effects.types.ts';
import type { Digest } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';

export type TreeAfter = ReadonlyMap<string, Digest | undefined>;

export interface Proposal {
  readonly entries: Entry[];
  readonly effects: readonly Effect[];
  readonly labels: readonly Label[];
  readonly manifestText: string;
  readonly manifestChanged: boolean;
  readonly refreshed: ReadonlySet<string>;
  readonly manifestWith: (trees: TreeAfter | undefined) => string;
  readonly notes: readonly string[];
  readonly textOf: (path: string) => string | undefined;
}
