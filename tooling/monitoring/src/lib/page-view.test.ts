import type { EpochMilliseconds } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { MonitorState } from './monitor.types.ts';
import { viewOf } from './page-view.pure.ts';

const at = 0 as EpochMilliseconds;
const quiet: MonitorState = {
  at,
  size: { capacity: 12, pushReserve: 2 },
  cores: 16,
  holders: [],
  waiters: [],
  loads: [],
  history: [{ at, slotsByCheckout: new Map(), waiting: 0, busyCores: 0 }],
  colours: new Map(),
};
const timeOf = (): string => '10:00:00';
const holder = { checkout: 'alpha', step: 'verify:quick:test', slots: 4, heldMilliseconds: 65_000 };
const load = { checkout: 'alpha', processes: 3, cores: 2 };

describe('success cases', () => {
  it('draws one mark for each held, free and reserved slot', () => {
    // ARRANGE
    const state = { ...quiet, holders: [holder], colours: new Map([['alpha', 0]]) };
    const marks = { held: 4, free: 6, reserved: 2 };
    // ACT
    const { slots = '' } = viewOf(state, timeOf);
    // ASSERT
    expect(slots.split('slot series-0')).toHaveLength(marks.held + 1);
    expect(slots.split('slot free')).toHaveLength(marks.free + 1);
    expect(slots.split('slot reserved')).toHaveLength(marks.reserved + 1);
  });
});

describe('failure cases', () => {
  it('flags a checkout that runs gate tools without holding slots', () => {
    // ARRANGE
    const flag = '<span class="flag">No</span>';
    // ACT
    const outside = viewOf({ ...quiet, loads: [load] }, timeOf).loads;
    const inside = viewOf({ ...quiet, loads: [load], holders: [holder] }, timeOf).loads;
    // ASSERT
    expect(outside).toContain(flag);
    expect(inside).not.toContain(flag);
  });

  it('escapes a name that holds markup', () => {
    // ARRANGE
    const markup = '<img src=x>';
    // ACT
    const view = viewOf({ ...quiet, holders: [{ ...holder, checkout: markup }] }, timeOf);
    // ASSERT
    expect(Object.values(view).join('')).not.toContain(markup);
  });
});

describe('edge cases', () => {
  it('says that the size is unknown when the pool is off', () => {
    // ARRANGE
    const words = 'size of the pool is unknown';
    // ACT
    const { notice } = viewOf({ ...quiet, size: undefined }, timeOf);
    // ASSERT
    expect(notice).toContain(words);
  });
});
