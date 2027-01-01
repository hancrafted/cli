import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { slotChoicesOf, slotProfileOf, userSettingsOf } from './slot-profile.pure.ts';

const shared = { cpuPercent: 75, pushReserve: 2, toolMaximum: 2, testMinimum: 3, testMaximum: 4 };
const agents = { ...shared, cpuPercent: 100 };
const path = '/config/config.json' as AbsolutePath;

describe('success cases', () => {
  describe('slotProfileOf', () => {
    it('is shared when nothing names a profile, and ships agents beside it', () => {
      // ARRANGE
      const names = [undefined, 'agents'];
      // ACT
      const actual = names.map((slotProfile) => slotProfileOf({ slotProfile }, undefined));
      // ASSERT
      expect(actual).toEqual([
        { name: 'shared', profile: shared, problems: [] },
        { name: 'agents', profile: agents, problems: [] },
      ]);
    });

    it('lets an entry with a built-in name override only the fields it gives', () => {
      // ARRANGE
      const config = { slotProfile: 'agents', slotProfiles: { agents: { testMaximum: 6, pushReserve: 0 } } };
      // ACT
      const actual = slotProfileOf(config, undefined);
      // ASSERT
      expect(actual.profile).toEqual({ ...agents, testMaximum: 6, pushReserve: 0 });
    });

    it('fills the fields a new profile leaves out from shared as configured', () => {
      // ARRANGE
      const slotProfiles = { night: { cpuPercent: 90 }, shared: { toolMaximum: 1 } };
      // ACT
      const actual = slotProfileOf({ slotProfile: 'night', slotProfiles }, undefined);
      // ASSERT
      expect(actual).toEqual({ name: 'night', profile: { ...shared, cpuPercent: 90, toolMaximum: 1 }, problems: [] });
    });

    it('prefers HANCRAFTED_SLOT_PROFILE to slotProfile, and ignores it when empty', () => {
      // ARRANGE
      const config = { slotProfile: 'shared' };
      // ACT
      const actual = ['agents', ''].map((forced) => slotProfileOf(config, forced).name);
      // ASSERT
      expect(actual).toEqual(['agents', 'shared']);
    });
  });

  describe('userSettingsOf', () => {
    it('hands on the object the file holds', () => {
      // ARRANGE
      const file = { kind: 'text', text: '{"slotProfile":"agents"}' } as const;
      // ACT
      const actual = userSettingsOf(path, file);
      // ASSERT
      expect(actual).toEqual({ path, found: true, values: { slotProfile: 'agents' }, problems: [] });
    });
  });

  describe('slotChoicesOf', () => {
    it('names the profile the file chooses as the current one', () => {
      // ARRANGE
      const settings = userSettingsOf('/config.json' as AbsolutePath, {
        kind: 'text',
        text: '{"slotProfile":"agents"}',
      });
      // ACT
      const actual = slotChoicesOf(settings);
      // ASSERT
      expect(actual).toMatchObject({ kind: 'usable', current: 'agents' });
    });
  });
});

describe('failure cases', () => {
  describe('userSettingsOf', () => {
    it('gives no values and names the file when it cannot be read or holds no JSON object', () => {
      // ARRANGE
      const files = [
        { kind: 'failed', code: 'EACCES' } as const,
        { kind: 'text', text: '{"slotProfile":' } as const,
        { kind: 'text', text: '["agents"]' } as const,
        { kind: 'text', text: 'null' } as const,
      ];
      // ACT
      const actual = files.map((file) => userSettingsOf(path, file));
      // ASSERT
      expect(actual.map((settings) => settings.values)).toEqual(Array(files.length).fill(undefined));
      expect(actual.flatMap((settings) => settings.problems)).toEqual([
        '/config/config.json ignored: it cannot be read (EACCES)',
        '/config/config.json ignored: it is not valid JSON',
        '/config/config.json ignored: it is not an object',
        '/config/config.json ignored: it is not an object',
      ]);
    });
  });

  describe('slotProfileOf', () => {
    it('keeps the base value of a field that is no whole number in its range, and says so', () => {
      // ARRANGE
      const entry = { cpuPercent: 101, pushReserve: -1, toolMaximum: 1.5, testMinimum: '3', testMaximum: 0 };
      // ACT
      const actual = slotProfileOf({ slotProfiles: { shared: entry } }, undefined);
      // ASSERT
      expect(actual.profile).toEqual(shared);
      expect(actual.problems).toEqual([
        'slotProfiles.shared.cpuPercent ignored: 101 is not a whole number from 1 to 100',
        'slotProfiles.shared.pushReserve ignored: -1 is not a whole number from 0',
        'slotProfiles.shared.toolMaximum ignored: 1.5 is not a whole number from 1',
        'slotProfiles.shared.testMinimum ignored: "3" is not a whole number from 1',
        'slotProfiles.shared.testMaximum ignored: 0 is not a whole number from 1',
      ]);
    });

    it('falls back to shared for an unknown name, and names where it came from', () => {
      // ARRANGE
      const sources = [
        slotProfileOf({ slotProfile: 'typo' }, undefined),
        slotProfileOf({}, 'toString'),
        slotProfileOf({ slotProfile: 7 }, undefined),
      ];
      // ACT
      const actual = sources.map(({ name, problems }) => [name, ...problems]);
      // ASSERT
      expect(actual).toEqual([
        ['shared', 'slotProfile "typo" is not a slot profile, using shared'],
        ['shared', 'HANCRAFTED_SLOT_PROFILE "toString" is not a slot profile, using shared'],
        ['shared', 'slotProfile 7 is not a slot profile, using shared'],
      ]);
    });

    it('ignores a field no profile has, and an entry or a table that is not an object', () => {
      // ARRANGE
      const configs = [
        { slotProfiles: { shared: { testMax: 9 } } },
        { slotProfiles: { night: 5 } },
        { slotProfiles: [] },
      ];
      // ACT
      const actual = configs.map((config) => slotProfileOf(config, undefined));
      // ASSERT
      expect(actual.map((selection) => selection.profile)).toEqual([shared, shared, shared]);
      expect(actual.flatMap((selection) => selection.problems)).toEqual([
        'slotProfiles.shared.testMax ignored: it is not a profile field',
        'slotProfiles.night ignored: it is not an object',
        'slotProfiles ignored: it is not an object',
      ]);
    });
  });
});

describe('edge cases', () => {
  describe('userSettingsOf', () => {
    it('reads a missing file as no values and no problem', () => {
      // ARRANGE
      const file = { kind: 'missing' } as const;
      // ACT
      const actual = userSettingsOf(path, file);
      // ASSERT
      expect(actual).toEqual({ path, found: false, values: undefined, problems: [] });
    });
  });

  describe('slotProfileOf', () => {
    it('lowers a testMinimum above testMaximum to testMaximum, and says so', () => {
      // ARRANGE
      const config = { slotProfiles: { shared: { testMaximum: 2 } } };
      // ACT
      const actual = slotProfileOf(config, undefined);
      // ASSERT
      expect(actual.profile).toEqual({ ...shared, testMinimum: 2, testMaximum: 2 });
      expect(actual.problems).toEqual(['slot profile shared: testMinimum 3 lowered to testMaximum 2']);
    });

    it('reads a config that is not an object as naming no profile', () => {
      // ARRANGE
      const configs = [undefined, null, 'agents', ['agents']];
      // ACT
      const actual = configs.map((config) => slotProfileOf(config, undefined));
      // ASSERT
      expect(actual).toEqual(Array(configs.length).fill({ name: 'shared', profile: shared, problems: [] }));
    });
  });
});
