import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Lease, LeaseId, ProcessRequest, SlotPool } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createEvalCommand } from '../index.ts';

const cwd = '/work/repo' as AbsolutePath;
const slotEnvironment = { HANCRAFTED_LEASE: 'lease-1:1' };
const FAKE_CLI_ASSET = 'packages/host/assets/fake-cli.sh';

function recordingPool(): { pool: SlotPool; events: string[] } {
  const events: string[] = [];
  const pool: SlotPool = {
    async acquire(_request, owner) {
      events.push(`acquire ${owner.label}`);
      const lease: Lease = {
        id: 'lease-1' as LeaseId,
        cpu: 1,
        timeoutScale: 1,
        environment: slotEnvironment,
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

function commandOn(pool: SlotPool, ports = memoryPorts()) {
  const agentHarness = hostAgentHarness(ports, { binaries: { claude: 'claude-stand-in' } });
  const settings = { live: false, claudeBinary: 'claude-stand-in' };
  return createEvalCommand({ ...ports, slots: pool, agentHarness }, settings, { suiteFolders: [] });
}

const SILENT_RESULT = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

function portsInstallingTheSkill() {
  return memoryPorts({
    assets: { [FAKE_CLI_ASSET]: 'echo fake' },
    respond(request: ProcessRequest, files) {
      if (request.command === 'tar') files.write(`${request.args[3]}/skills/s/SKILL.md`, 'skill');
      return SILENT_RESULT;
    },
  });
}

function leaseVariableOf(ports: ReturnType<typeof memoryPorts>, command: string): string | undefined {
  return ports.ran().find((request) => request.command === command)?.environment?.HANCRAFTED_LEASE;
}

describe('success cases', () => {
  it('holds one slot for an agent call and gives it back', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading(providerCall()), placeAt(cwd));

    // ASSERT
    expect(events).toEqual(['acquire eval:agent', 'release']);
  });

  it('holds one slot for a judge call and gives it back', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['judge'], ioReading(judgeCall), placeAt(cwd));

    // ASSERT
    expect(events).toEqual(['acquire eval:judge', 'release']);
  });

  it('hands the agent the environment of its slot, so a hancrafted call inside the agent draws on that slot', async () => {
    // ARRANGE
    const { pool } = recordingPool();
    const ports = portsInstallingTheSkill();

    // ACT
    await commandOn(pool, ports).run(['provider'], ioReading(providerCall()), placeAt(cwd));

    // ASSERT
    expect(leaseVariableOf(ports, 'bash')).toBe(slotEnvironment.HANCRAFTED_LEASE);
  });

  it('hands the judge the environment of its slot', async () => {
    // ARRANGE
    const { pool } = recordingPool();
    const ports = memoryPorts();

    // ACT
    await commandOn(pool, ports).run(['judge'], ioReading(judgeCall), placeAt(cwd));

    // ASSERT
    expect(leaseVariableOf(ports, 'claude-stand-in')).toBe(slotEnvironment.HANCRAFTED_LEASE);
  });
});

describe('failure cases', () => {
  it('takes no slot for a re-graded call, which runs no agent', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading(providerCall('/work/repo/old/promptfoo.json')), placeAt(cwd));

    // ASSERT
    expect(events).toEqual([]);
  });
});

describe('edge cases', () => {
  it('takes no slot for a judge call it cannot parse', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['judge'], ioReading('not json'), placeAt(cwd));

    // ASSERT
    expect(events).toEqual([]);
  });

  it('takes no slot for a call it cannot parse', async () => {
    // ARRANGE
    const { pool, events } = recordingPool();

    // ACT
    await commandOn(pool).run(['provider'], ioReading('not json'), placeAt(cwd));

    // ASSERT
    expect(events).toEqual([]);
  });
});
