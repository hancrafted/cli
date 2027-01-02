import type { PoolSnapshot } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { slotSettings } from '../index.ts';
import type { SlotOverrides, SlotSettingSources } from './slot-settings.types.ts';
import { AGENTS, SHARED, USER_FILE, userSettings, userSlots } from './user-settings.testing.ts';

const NO_OVERRIDES: SlotOverrides = { pool: undefined, profile: undefined, capacity: undefined };
const SNAPSHOT: PoolSnapshot = { bounded: true, capacity: 12, holders: [], waiting: [] };
const AGENTS_CHOSEN = userSettings({ value: userSlots('agents') });

const settingsOf = (sources: Partial<SlotSettingSources> = {}) =>
  slotSettings({
    machine: { cores: 16, platform: 'darwin', continuousIntegration: false },
    configured: true,
    overrides: NO_OVERRIDES,
    user: userSettings(),
    ...sources,
  });

describe('success cases', () => {
  it('gives the limits and the step sizes of the profile that the user chose', () => {
    // ARRANGE
    const user = AGENTS_CHOSEN;
    // ACT
    const actual = settingsOf({ user });
    // ASSERT
    expect(actual.enabled).toBe(true);
    expect(actual.limits).toEqual({ capacity: 15, pushReserve: 2 });
    expect(actual.stepSizes).toEqual(AGENTS);
  });

  it('puts the three overrides before the project config, the user file and the profile', () => {
    // ARRANGE
    const overrides = { pool: 'on', profile: 'shared', capacity: '5' };
    // ACT
    const actual = settingsOf({ user: AGENTS_CHOSEN, configured: false, overrides });
    // ASSERT
    expect(actual.enabled).toBe(true);
    expect(actual.limits.capacity).toBe(5);
    expect(actual.stepSizes).toEqual(SHARED);
  });
});

describe('failure cases', () => {
  it('names a broken user file, and each value of a usable one that it ignores, under the profile', () => {
    // ARRANGE
    const line = `${USER_FILE}:1: must be a map of keys`;
    const fault = { line: 2, key: ['slots', 'profiles'], wayOut: 'it is not an object' };
    const users = [userSettings({ kind: 'unreadable', lines: [line] }), userSettings({ faults: [fault] })];
    // ACT
    const actual = users.map((user) => settingsOf({ user }).describe(SNAPSHOT, true).slice(3));
    // ASSERT
    const profile =
      'slot profile: shared: cpuPercent 75, pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4';
    expect(actual).toEqual([
      [profile, `  ${line}; the whole file is ignored`, `slot settings: ${USER_FILE}`],
      [profile, '  slots.profiles ignored: it is not an object', `slot settings: ${USER_FILE}`],
    ]);
  });
});

describe('edge cases', () => {
  it('gives no step sizes while the pool is off', () => {
    // ARRANGE
    const configured = false;
    // ACT
    const actual = settingsOf({ configured });
    // ASSERT
    expect([actual.enabled, actual.stepSizes]).toEqual([false, undefined]);
  });
});
