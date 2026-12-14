import type { AgentSlot } from './agent-slot.types.ts';

export async function underAgentSlot<Answer>(
  { slots, cwd, label }: AgentSlot,
  work: () => Promise<Answer>,
): Promise<Answer> {
  const lease = await slots.acquire(
    { kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' },
    { repo: cwd, worktree: cwd, label },
  );
  try {
    return await work();
  } finally {
    lease.release();
  }
}
