import type { TriageAgent } from '../command/args.types.ts';

interface Files {
  readonly json: boolean;
  readonly set?: string;
  readonly config?: string;
}

export interface NewChecksArgs extends Files {
  readonly mode: 'run';
  readonly clones: string;
  readonly only?: readonly string[];
  readonly bugs: boolean;
  readonly agent: TriageAgent;
  readonly model?: string;
  readonly effort?: string;
  readonly parallel: number;
}

export interface ContinueChecksArgs extends Files {
  readonly mode: 'continue';
  readonly clones: string;
  readonly result: string;
  readonly parallel: number;
}

export interface RescoreChecksArgs extends Files {
  readonly mode: 'rescore';
  readonly result: string;
}

export type ChecksArgs = NewChecksArgs | ContinueChecksArgs | RescoreChecksArgs;
