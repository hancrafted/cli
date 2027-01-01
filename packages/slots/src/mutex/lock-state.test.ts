import { describe, expect, it } from 'vitest';

import { at } from '../fixtures/records.pure.ts';
import { decodeMutexOwner, highestGeneration, mutexLitter, vacant } from './lock-state.pure.ts';
import type { Generation } from './mutex.types.ts';

const NOW = at(100_000);
const held = (alive: boolean): Generation => ({
  kind: 'held',
  owner: { pid: 5, acquiredAt: at(1), token: 'five' },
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
    it('frees a released generation and one whose owner pid is dead at once, and a live owner once waited past 10 seconds', () => {
      // ARRANGE
      const waits: [Generation, number][] = [
        [{ kind: 'released' }, 0],
        [held(false), 0],
        [held(true), 10_001],
      ];
      // ACT
      const actual = waits.map(([generation, waited]) => vacant(generation, waited));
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
    it('keeps a live owner while the waiter has waited 10 seconds or less, whatever time the owner wrote', () => {
      // ARRANGE
      const generation = held(true);
      // ACT
      const actual = vacant(generation, 10_000);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('vacant', () => {
    it('gives a generation with no readable owner 10 seconds of waiting, then frees it', () => {
      // ARRANGE
      const generation: Generation = { kind: 'unreadable' };
      // ACT
      const actual = [vacant(generation, 10_000), vacant(generation, 10_001)];
      // ASSERT
      expect(actual).toEqual([false, true]);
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
