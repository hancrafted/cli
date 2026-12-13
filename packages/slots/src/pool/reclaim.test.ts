import type { EpochMilliseconds } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { reclaimable } from './reclaim.pure.ts';

const at = (milliseconds: number) => milliseconds as EpochMilliseconds;
const NOW = at(100_000);
describe('success cases', () => {
  describe('reclaimable', () => {
    it('reclaims a record whose pid is dead, however fresh its heartbeat', () => {
      // ARRANGE
      const record = { heartbeatAt: NOW };
      // ACT
      const actual = reclaimable(record, false, NOW);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('reclaims a record of a live pid whose heartbeat is older than 60 seconds', () => {
      // ARRANGE
      const record = { heartbeatAt: at(100_000 - 60_001) };
      // ACT
      const actual = reclaimable(record, true, NOW);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('reclaimable', () => {
    it('keeps a record of a live pid with a fresh heartbeat', () => {
      // ARRANGE
      const record = { heartbeatAt: at(100_000 - 5_000) };
      // ACT
      const actual = reclaimable(record, true, NOW);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('reclaimable', () => {
    it('keeps a record exactly 60 seconds old, since only older than that is stale', () => {
      // ARRANGE
      const record = { heartbeatAt: at(100_000 - 60_000) };
      // ACT
      const actual = reclaimable(record, true, NOW);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
