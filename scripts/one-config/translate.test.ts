import { describe, expect, it } from 'vitest';

import { migratedProject, migratedUser } from './translate.ts';

const SECTIONS = ['project', 'adr', 'slots'];

describe('success cases', () => {
  it('moves the keys of the sections and keeps the rest of the old file as it was', () => {
    // ARRANGE
    const old = '{\n  "slots": "on",\n  "hooks": [],\n  "adrPacks": ["hmod"]\n}\n';
    // ACT
    const actual = migratedProject(old, { present: 'exitCodes: {}\n', sections: SECTIONS });
    // ASSERT
    expect(actual).toEqual({
      config: 'exitCodes: {}\nadr:\n  packs: [hmod]\nslots:\n  enabled: true\n',
      rest: '{\n  "hooks": []\n}\n',
    });
  });

  it('gives the profile of a user and its fields their new names', () => {
    // ARRANGE
    const old = '{"slotProfile":"mine","slotProfiles":{"mine":{"cpuPercent":50,"pushReserve":2}}}';
    // ACT
    const actual = migratedUser(old, '');
    // ASSERT
    expect(actual.config).toBe(
      'slots:\n  profile: mine\n  profiles:\n    mine:\n      cpuPercent: 50\n      pushReserveSlots: 2\n',
    );
  });
});

describe('failure cases', () => {
  it('refuses to add a section that the new config has', () => {
    // ARRANGE
    const target = { present: 'adr: { packs: [] }\n', sections: SECTIONS };
    // ACT
    const actual = () => migratedProject('{ "adrPacks": ["hmod"] }', target);
    // ASSERT
    expect(actual).toThrow('the new config has adr already');
  });
});

describe('edge cases', () => {
  it('leaves a file without such a key alone, and replaces a file that has no other', () => {
    // ARRANGE
    const target = { present: '', sections: SECTIONS };
    // ACT
    const actual = ['{ "hooks": [] }', '{ "adrPacks": [] }', '{}', '{ broken'].map((old) =>
      migratedProject(old, target),
    );
    // ASSERT
    expect(actual).toEqual([
      undefined,
      { config: 'adr:\n  packs: []\n', rest: undefined },
      { config: '', rest: undefined },
      { config: '{ broken', rest: undefined },
    ]);
  });
});
