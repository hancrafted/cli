import type { EpochMilliseconds } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { coloursFor, historyWith } from './history.pure.ts';
import type { Sample } from './monitor.types.ts';

const sampleAt = (at: number, ...checkouts: string[]): Sample => ({
  at: at as EpochMilliseconds,
  slotsByCheckout: new Map(checkouts.map((checkout) => [checkout, 1])),
  waiting: 0,
  busyCores: 0,
});

describe('success cases', () => {
  it('keeps the colour of a checkout when another one leaves', () => {
    // ARRANGE
    const before = coloursFor(new Map(), [sampleAt(0, 'alpha', 'beta')]);
    // ACT
    const after = coloursFor(before, [sampleAt(1, 'beta')]);
    // ASSERT
    expect(after.get('beta')).toBe(before.get('beta'));
  });
});

describe('failure cases', () => {
  it('gives a ninth checkout no colour instead of repeating one', () => {
    // ARRANGE
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    const colourCount = 8;
    // ACT
    const colours = coloursFor(new Map(), [sampleAt(0, ...names)]);
    // ASSERT
    expect(new Set(colours.values()).size).toBe(colourCount);
    expect(colours.has('i')).toBe(false);
  });
});

describe('edge cases', () => {
  it('drops a sample that is ten minutes old', () => {
    // ARRANGE
    const kept = sampleAt(1);
    const latest = sampleAt(600_000);
    // ACT
    const history = historyWith([sampleAt(0), kept], latest);
    // ASSERT
    expect(history).toEqual([kept, latest]);
  });
});
