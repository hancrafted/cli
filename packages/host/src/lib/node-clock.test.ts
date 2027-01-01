import { describe, expect, it } from 'vitest';

import { sleepAtLeast } from './node-clock.impure.ts';
import type { Timer } from './node-clock.types.ts';

function timerFiringEarly(earlyByMilliseconds: number, earlyWaits: number) {
  const state = { now: 1_000, waits: [] as number[] };
  const timer: Timer = {
    now: () => state.now,
    async wait(milliseconds) {
      state.waits.push(milliseconds);
      const early = state.waits.length <= earlyWaits ? earlyByMilliseconds : 0;
      state.now += milliseconds - early;
    },
  };
  return { timer, state };
}

describe('success cases', () => {
  describe('sleepAtLeast', () => {
    it('waits once when the timer fires on time', async () => {
      // ARRANGE
      const { timer, state } = timerFiringEarly(0, 0);
      // ACT
      await sleepAtLeast(timer)(20);
      // ASSERT
      expect(state.waits).toEqual([20]);
      expect(state.now).toBe(1_020);
    });
  });
});

describe('failure cases', () => {
  describe('sleepAtLeast', () => {
    it('waits again for the remainder when the timer fires 1 ms early, so the clock has moved the full time', async () => {
      // ARRANGE
      const { timer, state } = timerFiringEarly(1, 1);
      // ACT
      await sleepAtLeast(timer)(20);
      // ASSERT
      expect(state.now - 1_000).toBeGreaterThanOrEqual(20);
      expect(state.waits).toEqual([20, 1]);
    });
  });
});

describe('edge cases', () => {
  describe('sleepAtLeast', () => {
    it('keeps waiting through several early firings until the time has passed', async () => {
      // ARRANGE
      const { timer, state } = timerFiringEarly(1, 3);
      // ACT
      await sleepAtLeast(timer)(20);
      // ASSERT
      expect(state.now - 1_000).toBeGreaterThanOrEqual(20);
    });

    it('does not wait for a sleep of no time', async () => {
      // ARRANGE
      const { timer, state } = timerFiringEarly(0, 0);
      // ACT
      await sleepAtLeast(timer)(0);
      // ASSERT
      expect(state.waits).toEqual([]);
    });
  });
});
