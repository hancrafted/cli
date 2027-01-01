import type { AbsolutePath, Lease, LeaseId, SlotPool, SlotRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { underAgentSlot } from './agent-slot.impure.ts';

const cwd = '/work/repo' as AbsolutePath;

function recordingPool(): { pool: SlotPool; events: string[]; requests: SlotRequest[] } {
  const events: string[] = [];
  const requests: SlotRequest[] = [];
  const pool: SlotPool = {
    async acquire(request, owner) {
      requests.push(request);
      events.push(`acquire ${owner.label} in ${owner.worktree}`);
      const lease: Lease = {
        id: 'lease-1' as LeaseId,
        cpu: 1,
        timeoutScale: 1,
        environment: {},
        release: () => void events.push('release'),
      };
      return lease;
    },
    snapshot: () => ({ bounded: true, capacity: 1, holders: [], waiting: [] }),
  };
  return { pool, events, requests };
}

describe('success cases', () => {
  it('holds one cpu slot for the length of the work and returns its answer', async () => {
    // ARRANGE
    const { pool, events, requests } = recordingPool();
    const work = async () => {
      events.push('work');
      return 'answer';
    };

    // ACT
    const answer = await underAgentSlot({ slots: pool, cwd, label: 'eval:agent' }, work);

    // ASSERT
    expect(answer).toBe('answer');
    expect(events).toEqual(['acquire eval:agent in /work/repo', 'work', 'release']);
    expect(requests).toEqual([{ kind: 'cpu', minimum: 1, maximum: 1, priority: 'other' }]);
  });
});

describe('failure cases', () => {
  it('gives the slot back when the work throws', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();
    const work = () => Promise.reject(new Error('the agent crashed'));

    // ACT
    const outcome = underAgentSlot({ slots: pool, cwd, label: 'eval:agent' }, work);

    // ASSERT
    await expect(outcome).rejects.toThrow('the agent crashed');
    expect(events.at(-1)).toBe('release');
  });
});

describe('edge cases', () => {
  it('never starts the work while the pool keeps the slot', async () => {
    // ARRANGE
    const pool: SlotPool = {
      acquire: () => new Promise<Lease>(() => undefined),
      snapshot: () => ({ bounded: true, capacity: 1, holders: [], waiting: [] }),
    };
    let started = false;

    // ACT
    void underAgentSlot({ slots: pool, cwd, label: 'eval:agent' }, async () => {
      started = true;
    });
    await new Promise((done) => setTimeout(done, 10));

    // ASSERT
    expect(started).toBe(false);
  });
});
