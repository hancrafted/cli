import type { GitHook, PlanName } from '../plan/plan.types.ts';

export type VerifyArgs =
  | { kind: 'plan'; name: PlanName; dryRun: boolean; hook: GitHook | null }
  | { kind: 'skippable'; name: PlanName }
  | { kind: 'mutation'; gate: boolean }
  | { kind: 'status' }
  | { kind: 'help' }
  | { kind: 'usage' };
