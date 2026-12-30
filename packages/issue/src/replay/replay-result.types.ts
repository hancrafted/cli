import type { ScriptResult } from '../evidence/finding.types.ts';
import type { AgentRun, CaseRun, Hashes } from '../score/score.types.ts';

export type Side = 'old' | 'new';

export type Outcome = 'holds' | 'does not hold' | 'unusable';

export type Graded = ScriptResult<Outcome>;

export interface GradedCheck {
  readonly script: string;
  readonly covers: string;
  readonly old: Graded;
  readonly new: Graded;
}

export interface GradedGone {
  readonly script: string;
  readonly quote: string;
  readonly old: Graded;
}

export interface Grading {
  readonly check?: GradedCheck;
  readonly gone?: GradedGone;
  readonly none?: string;
}

export type ReplayRun = AgentRun & Grading;

export type Verdict = 'right' | 'red after the change' | 'green before the change' | 'unusable' | 'none';

export interface ReplayResult {
  readonly at: string;
  readonly hancrafted: string;
  readonly hashes: Hashes;
  readonly agent: 'copilot' | 'claude';
  readonly standIn: boolean;
  readonly model: string | null;
  readonly effort: string | null;
  readonly selected: readonly string[];
  readonly notSelected: readonly string[];
  readonly complete: boolean;
  readonly results: Readonly<Record<string, CaseRun<ReplayRun>>>;
}
