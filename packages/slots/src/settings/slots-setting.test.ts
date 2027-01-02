import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';

import { slotCapacity, slotsEnabled } from './slots-setting.pure.ts';

const POSIX = 'darwin';
const WINDOWS = 'win32';

const machine = (variables: Record<string, string>, platform: string) => memoryPorts({ variables, platform }).machine;
const enabledOn = (computer: ReturnType<typeof machine>, configured: boolean): boolean =>
  slotsEnabled(computer, { forced: computer.variables.HANCRAFTED_SLOTS, configured });

describe('success cases', () => {
  describe('slotsEnabled', () => {
    it('follows the project config when the environment says nothing', () => {
      // ARRANGE
      const variables = {};
      // ACT
      const actual = [enabledOn(machine(variables, POSIX), false), enabledOn(machine(variables, POSIX), true)];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('lets HANCRAFTED_SLOTS win over the config and over CI', () => {
      // ARRANGE
      const forcedOff = { HANCRAFTED_SLOTS: 'off' };
      const forcedOn = { HANCRAFTED_SLOTS: 'on', CI: '1' };
      // ACT
      const actual = [enabledOn(machine(forcedOff, POSIX), true), enabledOn(machine(forcedOn, POSIX), false)];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });
  });

  describe('slotCapacity', () => {
    it('is the percent of the cores, never all of them, on 1, 2, 4, 8 and 16 cores', () => {
      // ARRANGE
      const cores = [1, 2, 4, 8, 16];
      // ACT
      const actual = [75, 100].map((cpuPercent) => cores.map((count) => slotCapacity(undefined, count, cpuPercent)));
      // ASSERT
      expect(actual).toEqual([
        [1, 1, 3, 6, 12],
        [1, 1, 3, 7, 15],
      ]);
    });

    it('lets HANCRAFTED_CPU_SLOTS override the percent', () => {
      // ARRANGE
      const override = '14';
      // ACT
      const actual = slotCapacity(override, 16, 75);
      // ASSERT
      expect(actual).toBe(14);
    });
  });
});

describe('failure cases', () => {
  describe('slotsEnabled', () => {
    it('turns the pool off under CI unless the environment forces it on', () => {
      // ARRANGE
      const variables = { CI: '1' };
      // ACT
      const actual = enabledOn(machine(variables, POSIX), true);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('turns the pool off on Windows whatever the config and HANCRAFTED_SLOTS say, since nothing proves it there', () => {
      // ARRANGE
      const forcedOn = { HANCRAFTED_SLOTS: 'on' };
      // ACT
      const actual = [enabledOn(machine({}, WINDOWS), true), enabledOn(machine(forcedOn, WINDOWS), true)];
      // ASSERT
      expect(actual).toEqual([false, false]);
    });

    it('ignores a HANCRAFTED_SLOTS value that is neither on nor off', () => {
      // ARRANGE
      const variables = { HANCRAFTED_SLOTS: 'maybe' };
      // ACT
      const actual = [enabledOn(machine(variables, POSIX), false), enabledOn(machine(variables, POSIX), true)];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('keeps the pool on for CI=false and CI=0, which say this is not CI', () => {
      // ARRANGE
      const values = ['false', '0'];
      // ACT
      const actual = values.map((CI) => enabledOn(machine({ CI }, POSIX), true));
      // ASSERT
      expect(actual).toEqual([true, true]);
    });
  });
});

describe('edge cases', () => {
  describe('slotCapacity', () => {
    it('ignores an override that is not a positive whole number', () => {
      // ARRANGE
      const overrides = ['0', '-2', '2.5', 'many', ''];
      // ACT
      const actual = overrides.map((value) => slotCapacity(value, 8, 100));
      // ASSERT
      expect(actual).toEqual([7, 7, 7, 7, 7]);
    });

    it('keeps one slot when the percent of the cores is below one', () => {
      // ARRANGE
      const cores = 4;
      // ACT
      const actual = slotCapacity(undefined, cores, 1);
      // ASSERT
      expect(actual).toBe(1);
    });
  });
});
