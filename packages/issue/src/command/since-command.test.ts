import { memoryAgentHarness, memoryCheckWorkshop, memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { triageWorld } from '../fixtures/triage-world.impure.ts';

const NOW = '2026-12-30T10:00:01';

const worldWith = (since: string) =>
  triageWorld(
    { memoryPorts, memoryAgentHarness, memoryCheckWorkshop },
    { labelsStep: 2, moving: { since }, evidence: {} },
  );

describe('success cases', () => {
  it.each([`${NOW}Z`, '2026-12-30T11:00:01+01:00'])('takes the present moment %s as since', async (since) => {
    // ARRANGE
    const subject = worldWith(since);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect([actual.code, actual.err]).toEqual([0, '']);
  });
});

describe('failure cases', () => {
  it.each([['triage', '12', '--write'], ['triage', '--all', '--write'], ['summary']])(
    'refuses a since in the future for %s, and names the value and the present time in UTC',
    async (...argv) => {
      // ARRANGE
      const since = '2026-12-30T12:00:02+02:00';
      const subject = worldWith(since);
      // ACT
      const actual = await subject.run(...argv);
      // ASSERT
      expect([actual.code, subject.calls()]).toEqual([2, []]);
      for (const part of ['closing', 'ready'])
        expect(actual.err).toContain(
          `read the config: parts.${part}.since: ${since} is in the future, because it is now ${NOW}.000Z in UTC\n`,
        );
    },
  );
});

describe('edge cases', () => {
  it.each([NOW, '2026-12-30'])('refuses the since %s, because it has no time zone', async (since) => {
    // ARRANGE
    const subject = worldWith(since);
    // ACT
    const actual = await subject.run('summary');
    // ASSERT
    expect(actual.code).toBe(2);
    expect(actual.err).toContain('parts.closing.since: must be an ISO date and time with a time zone, such as');
  });
});
