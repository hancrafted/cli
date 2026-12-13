import { memoryPorts } from '@hancrafted/host/testing';
import { describe, expect, it } from 'vitest';
import { slotCapacity, slotsEnabled, slotsSettingOf } from './slots-setting.pure.ts';

const POSIX = 'darwin';
const WINDOWS = 'win32';

const machine = (variables: Record<string, string>, platform: string) => memoryPorts({ variables, platform }).machine;

describe('success cases', () => {
  describe('slotsEnabled', () => {
    it('defaults to off, so the pool runs only when something turns it on', () => {
      // ARRANGE
      const variables = {};
      // ACT
      const actual = slotsEnabled(machine(variables, POSIX), undefined);
      // ASSERT
      expect(actual).toBe(false);
    });

    it('turns on for HANCRAFTED_SLOTS on alone', () => {
      // ARRANGE
      const variables = { HANCRAFTED_SLOTS: 'on' };
      // ACT
      const actual = slotsEnabled(machine(variables, POSIX), undefined);
      // ASSERT
      expect(actual).toBe(true);
    });

    it('follows harness.config.json when the environment says nothing', () => {
      // ARRANGE
      const variables = {};
      // ACT
      const actual = [slotsEnabled(machine(variables, POSIX), 'off'), slotsEnabled(machine(variables, POSIX), 'on')];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('lets HANCRAFTED_SLOTS win over the config and over CI', () => {
      // ARRANGE
      const forcedOff = { HANCRAFTED_SLOTS: 'off' };
      const forcedOn = { HANCRAFTED_SLOTS: 'on', CI: '1' };
      // ACT
      const actual = [slotsEnabled(machine(forcedOff, POSIX), 'on'), slotsEnabled(machine(forcedOn, POSIX), 'off')];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });
  });

  describe('slotCapacity', () => {
    it('is all cores but one, and HANCRAFTED_CPU_SLOTS overrides it', () => {
      // ARRANGE
      const cores = 16;
      // ACT
      const actual = [slotCapacity({}, cores), slotCapacity({ HANCRAFTED_CPU_SLOTS: '5' }, cores)];
      // ASSERT
      expect(actual).toEqual([15, 5]);
    });
  });

  describe('slotsSettingOf', () => {
    it('reads on and off, as words or as true and false, from a parsed harness.config.json', () => {
      // ARRANGE
      const configs = [{ slots: 'on' }, { slots: 'off' }, { slots: true }, { slots: false }];
      // ACT
      const actual = configs.map(slotsSettingOf);
      // ASSERT
      expect(actual).toEqual(['on', 'off', 'on', 'off']);
    });
  });
});

describe('failure cases', () => {
  describe('slotsEnabled', () => {
    it('turns the pool off under CI unless the environment forces it on', () => {
      // ARRANGE
      const variables = { CI: '1' };
      // ACT
      const actual = [
        slotsEnabled(machine(variables, POSIX), undefined),
        slotsEnabled(machine(variables, POSIX), 'on'),
      ];
      // ASSERT
      expect(actual).toEqual([false, false]);
    });

    it('turns the pool off on Windows whatever the config and HANCRAFTED_SLOTS say, since nothing proves it there', () => {
      // ARRANGE
      const forcedOn = { HANCRAFTED_SLOTS: 'on' };
      // ACT
      const actual = [
        slotsEnabled(machine({}, WINDOWS), undefined),
        slotsEnabled(machine({}, WINDOWS), 'on'),
        slotsEnabled(machine(forcedOn, WINDOWS), 'on'),
      ];
      // ASSERT
      expect(actual).toEqual([false, false, false]);
    });

    it('ignores a HANCRAFTED_SLOTS value that is neither on nor off', () => {
      // ARRANGE
      const variables = { HANCRAFTED_SLOTS: 'maybe' };
      // ACT
      const actual = [slotsEnabled(machine(variables, POSIX), 'off'), slotsEnabled(machine(variables, POSIX), 'on')];
      // ASSERT
      expect(actual).toEqual([false, true]);
    });

    it('keeps the pool on for CI=false and CI=0, which say this is not CI', () => {
      // ARRANGE
      const values = ['false', '0'];
      // ACT
      const actual = values.map((CI) => slotsEnabled(machine({ CI }, POSIX), 'on'));
      // ASSERT
      expect(actual).toEqual([true, true]);
    });
  });

  describe('slotsSettingOf', () => {
    it('answers nothing for a missing key, another value, an array or a non-object', () => {
      // ARRANGE
      const configs = [{}, { slots: 'sometimes' }, { slots: 1 }, { slots: null }, [], null, 'on'];
      // ACT
      const actual = configs.map(slotsSettingOf);
      // ASSERT
      expect(actual).toEqual(Array(configs.length).fill(undefined));
    });
  });
});

describe('edge cases', () => {
  describe('slotCapacity', () => {
    it('ignores an override that is not a positive whole number', () => {
      // ARRANGE
      const overrides = ['0', '-2', '2.5', 'many', ''];
      // ACT
      const actual = overrides.map((value) => slotCapacity({ HANCRAFTED_CPU_SLOTS: value }, 8));
      // ASSERT
      expect(actual).toEqual([7, 7, 7, 7, 7]);
    });

    it('keeps one slot on a single-core machine', () => {
      // ARRANGE
      const cores = 1;
      // ACT
      const actual = slotCapacity({}, cores);
      // ASSERT
      expect(actual).toBe(1);
    });
  });
});
