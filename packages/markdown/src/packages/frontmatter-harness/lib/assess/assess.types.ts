import type { AssessEvidence } from '../../../response-contract/index.ts';

export type Freshness =
  | { state: 'stale'; evidence: AssessEvidence }
  | { state: 'fresh'; evidence: AssessEvidence }
  | { state: 'unassessable' };
