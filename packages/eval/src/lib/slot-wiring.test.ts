import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Lease, LeaseId, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { createEvalCommand } from '../index.ts';

const cwd = '/work/repo' as AbsolutePath;

function recordingPool(): { pool: SlotPool; events: string[] } {
  const events: string[] = [];
  const pool: SlotPool = {
    async acquire(_request, owner) {
      events.push(`acquire ${owner.label}`);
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
  return { pool, events };
}

function ioReading(stdin: string): Io {
  return { out: () => undefined, err: () => undefined, readStdin: () => Promise.resolve(stdin) };
}

const providerCall = (regradeFrom?: string) =>
  JSON.stringify({
    run: {
      repo: '/work/repo',
      skillFolder: '/work/repo/evals/skills/s',
      ref: 'abc',
      runId: 'a1b2c3d4',
      receiverPort: 49_321,
      ...(regradeFrom === undefined ? {} : { regradeFrom }),
      self: ['hancrafted'],
    },
    options: { config: { agent: 'fake' } },
    prompt: 'hello',
    context: {},
    occurrence: 0,
  });

const judgeCall = JSON.stringify({ options: { config: { model: 'sonnet' } }, prompt: 'grade' });

function commandOn(pool: SlotPool) {
  return createEvalCommand({ ...memoryPorts(), slots: pool }, { live: false });
}

describe('success cases', () => {
  it('holds one slot for an agent call and gives it back', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading(providerCall()), cwd);

    // ASSERT
    expect(events).toEqual(['acquire eval:agent', 'release']);
  });

  it('holds one slot for a judge call and gives it back', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['judge'], ioReading(judgeCall), cwd);

    // ASSERT
    expect(events).toEqual(['acquire eval:judge', 'release']);
  });
});

describe('failure cases', () => {
  it('takes no slot for a re-graded call, which runs no agent', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading(providerCall('/work/repo/old/promptfoo.json')), cwd);

    // ASSERT
    expect(events).toEqual([]);
  });
});

describe('edge cases', () => {
  it('takes no slot for a call it cannot parse', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading('not json'), cwd);

    // ASSERT
    expect(events).toEqual([]);
  });
});
