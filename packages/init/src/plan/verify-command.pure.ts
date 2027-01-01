import type { PlanName } from '@hancrafted/verify/contract';

import type { IntegrationId } from './plan.types.ts';

const BINARY = 'hancrafted';

export const CALLS_THE_BINARY: readonly IntegrationId[] = ['verify', 'mutation', 'markdown-harness', 'eval'];

export function verifyCommand(plan: PlanName | 'mutation', ...flags: readonly string[]): string {
  return [BINARY, 'verify', plan, ...flags].join(' ');
}
