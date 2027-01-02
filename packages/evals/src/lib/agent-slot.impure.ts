import type { Lease } from '@hancrafted/kernel';

import type { AgentSlot } from './agent-slot.types.ts';

export function sayWhenThePoolIsOff({ slots }: Pick<AgentSlot, 'slots'>): void {
  slots.snapshot();
}

export async function underAgentSlot<Answer>(
  { slots, cwd, label }: AgentSlot,
  work: (leaseEnvironment: Lease['environment']) => Promise<Answer>,
): Promise<Answer> {
  const lease = await slots.acquire(
    { kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' },
    { repo: cwd, worktree: cwd, label },
  );
  try {
    return await work(lease.environment);
  } finally {
    lease.release();
  }
}
