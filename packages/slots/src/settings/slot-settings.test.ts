import type { AbsolutePath, FsRead, PoolSnapshot } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { slotSettings } from '../index.ts';
import type { SlotOverrides, SlotSettingSources } from './slot-settings.types.ts';

const path = '/config/config.json' as AbsolutePath;
const shared = { cpuPercent: 75, pushReserve: 2, toolMaximum: 2, testMinimum: 3, testMaximum: 4 };
const AGENTS_FILE: FsRead = { kind: 'text', text: '{"slotProfile":"agents"}' };
const NO_OVERRIDES: SlotOverrides = { pool: undefined, profile: undefined, capacity: undefined };
const BROKEN_FILE: FsRead = { kind: 'text', text: '{"slotProfile":' };

interface Given extends Partial<Omit<SlotSettingSources, 'userFile'>> {
  readonly content?: FsRead;
}

const settingsOf = ({ content = { kind: 'missing' }, ...sources }: Given = {}) =>
  slotSettings({
    machine: { cores: 16, platform: 'darwin', continuousIntegration: false },
    projectConfig: { slots: 'on' },
    overrides: NO_OVERRIDES,
    ...sources,
    userFile: { path, content },
  });

describe('success cases', () => {
  describe('slotSettings', () => {
    it('gives the limits and the step sizes of the profile that the user chose', () => {
      // ARRANGE
      const content = AGENTS_FILE;
      // ACT
      const actual = settingsOf({ content });
      // ASSERT
      expect(actual.enabled).toBe(true);
      expect(actual.limits).toEqual({ capacity: 15, pushReserve: 2 });
      expect(actual.stepSizes).toEqual({ ...shared, cpuPercent: 100 });
    });

    it('puts the three overrides before the project config, the user file and the profile', () => {
      // ARRANGE
      const overrides = { pool: 'on', profile: 'shared', capacity: '5' };
      // ACT
      const actual = settingsOf({ content: AGENTS_FILE, projectConfig: { slots: 'off' }, overrides });
      // ASSERT
      expect(actual.enabled).toBe(true);
      expect(actual.limits.capacity).toBe(5);
      expect(actual.stepSizes).toEqual(shared);
    });
  });
});

describe('failure cases', () => {
  describe('slotSettings', () => {
    it('goes on with the shared profile for a broken user file, and names the file under the pool', () => {
      // ARRANGE
      const snapshot: PoolSnapshot = { bounded: true, capacity: 12, holders: [], waiting: [] };
      // ACT
      const actual = settingsOf({ content: BROKEN_FILE });
      // ASSERT
      expect(actual.stepSizes).toEqual(shared);
      expect(actual.describe(snapshot)).toEqual([
        'slot pool: 0 of 12 cpu slots held',
        'holding: nothing',
        'waiting: nobody',
        'slot profile: shared: cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4',
        '  /config/config.json ignored: it is not valid JSON',
        'slot settings: /config/config.json',
      ]);
    });
  });
});

describe('edge cases', () => {
  describe('slotSettings', () => {
    it('gives no step sizes while the pool is off', () => {
      // ARRANGE
      const projectConfig = undefined;
      // ACT
      const actual = settingsOf({ projectConfig });
      // ASSERT
      expect([actual.enabled, actual.stepSizes]).toEqual([false, undefined]);
    });
  });
});
