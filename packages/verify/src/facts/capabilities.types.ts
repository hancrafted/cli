import type { Requirement } from '../plan/plan.types.ts';

export interface Capabilities {
  has(requirement: Requirement): Promise<boolean>;
}

export interface CandidateConfig {
  path: string;
  text: string | undefined;
}
