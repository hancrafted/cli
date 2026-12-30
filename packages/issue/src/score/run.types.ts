import type { TicketText } from '../ticket/ticket.types.ts';
import type { AgentRun } from './score.types.ts';

export interface Triable {
  readonly id: string;
  readonly ticket: TicketText;
}

export interface Runners<Case, Run extends AgentRun> {
  readonly attempt: (each: Case) => Promise<Run>;
  readonly width: number;
  readonly keep: (id: string, run: Run) => void;
  readonly stopped: () => void;
}
