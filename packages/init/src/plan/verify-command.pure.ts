import type { PlanName } from '@hancrafted/verify/contract';

const BINARY = 'hancrafted';

export function verifyCommand(plan: PlanName, ...flags: readonly string[]): string {
  return [BINARY, 'verify', plan, ...flags].join(' ');
}

export function mutationCommand(...flags: readonly string[]): string {
  return [BINARY, 'verify', 'mutation', ...flags].join(' ');
}
