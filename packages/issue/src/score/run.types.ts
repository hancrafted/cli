import type { TriageRun } from '../triage/run-triage.types.ts';
import type { AgentRun } from './score.types.ts';

export interface Runners {
  readonly triage: TriageRun;
  readonly width: number;
  readonly keep: (id: string, run: AgentRun) => void;
  readonly stopped: () => void;
}
