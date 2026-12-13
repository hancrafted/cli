import type { PlanName } from '@hancrafted/verify/contract';
import type { IntegrationId } from './plan.types.ts';

const BINARY = 'hancrafted';

export const CALLS_THE_BINARY: readonly IntegrationId[] = ['verify', 'mutation', 'markdown-harness'];

export function verifyCommand(plan: PlanName, ...flags: readonly string[]): string {
  return [BINARY, 'verify', plan, ...flags].join(' ');
}

export function mutationCommand(...flags: readonly string[]): string {
  return [BINARY, 'verify', 'mutation', ...flags].join(' ');
}
