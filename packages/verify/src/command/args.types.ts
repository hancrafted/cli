import type { PlanName } from '../plan/plan.types.ts';
import type { HookKind } from '../plan/plans.types.ts';

export type VerifyArgs =
  | { kind: 'plan'; name: PlanName; dryRun: boolean; hook: HookKind | null }
  | { kind: 'skippable'; name: PlanName }
  | { kind: 'mutation'; gate: boolean }
  | { kind: 'status' }
  | { kind: 'help' }
  | { kind: 'usage' };
