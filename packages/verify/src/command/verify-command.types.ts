import type { VerifyArgs } from './args.types.ts';

export type PlanRequest = Extract<VerifyArgs, { kind: 'plan' }>;
