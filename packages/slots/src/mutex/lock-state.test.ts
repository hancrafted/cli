import type { EpochMilliseconds } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { decodeMutexOwner, mutexBroken } from './lock-state.pure.ts';
import type { MutexOwner } from './mutex.types.ts';

const at = (milliseconds: number) => milliseconds as EpochMilliseconds;
const NOW = at(100_000);
const owner = (acquiredAgo: number): MutexOwner => ({
  pid: 5,
  acquiredAt: at(100_000 - acquiredAgo),
  token: 'five',
});

describe('success cases', () => {
  describe('decodeMutexOwner', () => {
    it('reads back the pid, the time and the token an owner file holds', () => {
      // ARRANGE
      const text = JSON.stringify({ pid: 9, acquiredAt: 77, token: 'nine' });
      // ACT
      const actual = decodeMutexOwner(text);
      // ASSERT
      expect(actual).toEqual({ pid: 9, acquiredAt: at(77), token: 'nine' });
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
  describe('decodeMutexOwner', () => {
    it('answers nothing for an owner file without a token, so the age of its directory decides', () => {
      // ARRANGE
      const text = JSON.stringify({ pid: 9, acquiredAt: 77 });
      // ACT
      const actual = decodeMutexOwner(text);
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('answers nothing for an empty owner file left by a crash', () => {
      // ARRANGE
      const text = '';
      // ACT
      const actual = decodeMutexOwner(text);
      // ASSERT
      expect(actual).toBeUndefined();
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
