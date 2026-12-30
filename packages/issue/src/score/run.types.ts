import type { TicketText } from '../ticket/ticket.types.ts';
import type { TriageRun } from '../triage/run-triage.types.ts';
import type { AgentRun } from './score.types.ts';

export interface Triable {
  readonly id: string;
  readonly ticket: TicketText;
}

export interface Runners {
  readonly triage: TriageRun;
  readonly width: number;
  readonly keep: (id: string, run: AgentRun) => void;
  readonly stopped: () => void;
}
