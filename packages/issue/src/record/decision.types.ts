import type { AgentUsage } from '@hancrafted/kernel';
import type { PartStep } from '../config/config.types.ts';
import type { Finding } from '../evidence/finding.types.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import type { MoveTarget } from '../evidence/move.types.ts';
import type { Written } from '../triage/write.types.ts';

export type DecisionKind = 'triaged' | 'skipped' | 'dropped' | 'failed';

export interface Basis {
  readonly textHash: string | null;
  readonly agent: string;
  readonly model: string | null;
  readonly effort: string | null;
  readonly skillHash: string;
  readonly configHash: string;
  readonly fieldsHash?: string;
}

export interface Decision extends Basis {
  readonly id: string;
  readonly time: string;
  readonly ticket: string;
  readonly kind: DecisionKind;
  readonly write: boolean;
  readonly steps: Readonly<Record<string, PartStep>>;
  readonly proposal?: Proposal;
  readonly finding?: Finding;
  readonly reasons: readonly string[];
  readonly refusedConnections: readonly string[];
  readonly leftOutComments: number;
  readonly written: Written;
  readonly milliseconds: number;
  readonly modelAnswered?: boolean;
  readonly usage?: AgentUsage;
}

export interface Intent {
  readonly id: string;
  readonly time: string;
  readonly ticket: string;
  readonly labels: readonly string[];
  readonly move?: MoveTarget;
}

export interface Unreadable {
  readonly file: string;
  readonly problem: string;
}

export interface Records {
  readonly decisions: readonly Decision[];
  readonly intents: readonly Intent[];
  readonly unreadable: readonly Unreadable[];
}

export interface DecisionStore {
  intend(intent: Intent): void;
  save(decision: Decision): void;
  read(): Records;
}
