import { describe, expect, it } from 'vitest';
import { at } from '../fixtures/records.pure.ts';
import { decodeMutexOwner, highestGeneration, mutexLitter, vacant } from './lock-state.pure.ts';
import type { Generation } from './mutex.types.ts';

const NOW = at(100_000);
const held = (acquiredAgo: number, alive: boolean): Generation => ({
  kind: 'held',
  owner: { pid: 5, acquiredAt: at(100_000 - acquiredAgo), token: 'five' },
  alive,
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

  describe('vacant', () => {
    it('frees a released generation, one whose owner pid is dead and one a live owner has held past 10 seconds', () => {
      // ARRANGE
      const generations: Generation[] = [{ kind: 'released' }, held(0, false), held(10_001, true)];
      // ACT
      const actual = generations.map((generation) => vacant(generation, NOW));
      // ASSERT
      expect(actual).toEqual([true, true, true]);
    });
  });

  describe('highestGeneration', () => {
    it('picks the largest generation by number and ignores every other name', () => {
      // ARRANGE
      const names = ['9', '10', 'staging.1-2-3', 'owner.json', '2'];
      // ACT
      const actual = highestGeneration(names);
      // ASSERT
      expect(actual).toBe(10);
    });
  });

  describe('mutexLitter', () => {
    it('removes every generation below the one held', () => {
      // ARRANGE
      const names = ['3', '9', '10', '11'];
      // ACT
      const actual = names.map((name) => mutexLitter({ name, modifiedAt: NOW }, 10, NOW));
      // ASSERT
      expect(actual).toEqual([true, true, false, false]);
    });
  });
});

describe('failure cases', () => {
  describe('decodeMutexOwner', () => {
    it('answers nothing for an owner file without a token, so the age of its generation decides', () => {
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

  describe('vacant', () => {
    it('keeps a generation a live owner has held for less than 10 seconds', () => {
      // ARRANGE
      const generation = held(9_999, true);
      // ACT
      const actual = vacant(generation, NOW);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('vacant', () => {
    it('gives a generation with no readable owner 10 seconds, then frees it', () => {
      // ARRANGE
      const fresh: Generation = { kind: 'unreadable', modifiedAt: at(100_000 - 9_999) };
      const old: Generation = { kind: 'unreadable', modifiedAt: at(100_000 - 10_001) };
      // ACT
      const actual = [vacant(fresh, NOW), vacant(old, NOW)];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('keeps a generation that vanished while it was being inspected', () => {
      // ARRANGE
      const generation: Generation = { kind: 'unreadable', modifiedAt: undefined };
      // ACT
      const actual = vacant(generation, NOW);
      // ASSERT
      expect(actual).toBe(false);
    });
  });

  describe('highestGeneration', () => {
    it('answers nothing for a mutex folder with no generation yet', () => {
      // ARRANGE
      const names = ['staging.1-2-3'];
      // ACT
      const actual = highestGeneration(names);
      // ASSERT
      expect(actual).toBeUndefined();
    });
  });

  describe('mutexLitter', () => {
    it('removes a staging or trash directory a crash left only once it is older than 10 seconds', () => {
      // ARRANGE
      const entries = ['staging.1-2-3', 'trash.1-2-4.7'].flatMap((name) => [
        { name, modifiedAt: at(100_000 - 9_999) },
        { name, modifiedAt: at(100_000 - 10_001) },
      ]);
      // ACT
      const actual = entries.map((entry) => mutexLitter(entry, 10, NOW));
      // ASSERT
      expect(actual).toEqual([false, true, false, true]);
    });
  });
});
