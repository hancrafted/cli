import type { Requirement } from '../plan/plan.types.ts';

export interface Capabilities {
  has(requirement: Requirement): boolean;
}
