import type { Concluded } from '../evidence/conclude.types.ts';
import type { Evidence } from '../evidence/evidence.types.ts';
import type { Unusable, Usable } from '../evidence/finding.types.ts';
import type { EndedAnswer } from '../evidence/investigate.types.ts';
import type { Hashes, Measured, Results } from '../score/score.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';

export type Side = 'old' | 'new';

export type Grade = 'holds' | 'does not hold' | 'unusable' | 'not graded';

interface NotGraded {
  readonly result: 'not graded';
  readonly reasons: readonly string[];
  readonly publicReasons: readonly string[];
  readonly unended?: true;
}

export type Graded = Usable<'holds' | 'does not hold'> | Unusable | NotGraded;

export interface GradedCheck {
  readonly old: Graded;
  readonly new: Graded;
}

export interface GradedGone {
  readonly old: Graded;
  readonly new?: Graded;
}

interface Kept extends Measured {
  readonly names?: 'replaced' | 'lost';
}

export interface AnsweredRun extends Kept {
  readonly kind: 'answered';
  readonly answer: EndedAnswer;
  readonly problems?: readonly string[];
}

export interface FailedRun extends Kept {
  readonly kind: 'refused' | 'run-failed' | 'not-started';
  readonly problems: readonly string[];
  readonly answer?: EndedAnswer;
}

export interface ProposedRun extends Kept, Partial<Concluded> {
  readonly kind: 'proposed';
  readonly proposal: Proposal;
  readonly evidence: Evidence;
  readonly check?: GradedCheck;
  readonly gone?: GradedGone;
}

export type ReplayRun = AnsweredRun | FailedRun | ProposedRun;

export type CheckVerdict =
  | 'right'
  | 'red after the change'
  | 'green before the change'
  | 'unusable'
  | 'not graded'
  | 'none';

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
  readonly results: Results<ReplayRun>;
}
