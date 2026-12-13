import type { PlanName } from '../plan/plan.types.ts';

export type VerifyArgs =
  | { kind: 'plan'; name: PlanName; dryRun: boolean; fromHook: boolean }
  | { kind: 'mutation'; gate: boolean }
  | { kind: 'status' }
  | { kind: 'usage' };
