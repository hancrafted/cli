import type { EpochMilliseconds } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { MutexOwner } from './pool.types.ts';
import { mutexBroken, reclaimable } from './reclaim.pure.ts';

const at = (milliseconds: number) => milliseconds as EpochMilliseconds;
const NOW = at(100_000);
const owner = (acquiredAgo: number): MutexOwner => ({
  pid: 5,
  acquiredAt: at(100_000 - acquiredAgo),
  token: 'five',
});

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

  describe('mutexBroken', () => {
    it('breaks a mutex whose owner pid is dead', () => {
      // ARRANGE
      const state = { owner: owner(0), modifiedAt: NOW, alive: false };
      // ACT
      const actual = mutexBroken(state, NOW);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('breaks a mutex held by a live owner for more than 10 seconds', () => {
      // ARRANGE
      const state = { owner: owner(10_001), modifiedAt: NOW, alive: true };
      // ACT
      const actual = mutexBroken(state, NOW);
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

  describe('mutexBroken', () => {
    it('keeps a mutex held by a live owner for less than 10 seconds', () => {
      // ARRANGE
      const state = { owner: owner(9_999), modifiedAt: NOW, alive: true };
      // ACT
      const actual = mutexBroken(state, NOW);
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

  describe('mutexBroken', () => {
    it('gives a mutex directory with no owner file 10 seconds to receive one, then breaks it', () => {
      // ARRANGE
      const fresh = { owner: undefined, modifiedAt: at(100_000 - 9_999), alive: false };
      const old = { owner: undefined, modifiedAt: at(100_000 - 10_001), alive: false };
      // ACT
      const actual = [mutexBroken(fresh, NOW), mutexBroken(old, NOW)];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('leaves a mutex that vanished while it was being inspected', () => {
      // ARRANGE
      const state = { owner: undefined, modifiedAt: undefined, alive: false };
      // ACT
      const actual = mutexBroken(state, NOW);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
