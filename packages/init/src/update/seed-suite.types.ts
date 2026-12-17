import type { Entry } from './reconcile.types.ts';

export interface ReconciledSuites {
  readonly entries: Entry[];
  readonly notes: readonly string[];
}
