import { readUserConfig } from '@hancrafted/config';
import { USER_SLOTS_SECTION } from '@hancrafted/slots';
import { describe, expect, it } from 'vitest';

const SHARED = { cpuPercent: 75, pushReserveSlots: 2, maxToolSlots: 2, minTestSlots: 3, maxTestSlots: 4 };
const AGENTS = { ...SHARED, cpuPercent: 100 };
const SHIPPED = { profile: 'shared', profiles: { shared: SHARED, agents: AGENTS } };

function read(text: string) {
  const { value, faults } = readUserConfig({ path: '/u.yaml', content: { kind: 'text', text } }, USER_SLOTS_SECTION);
  return { value, faults: faults.map(({ key, wayOut }) => `${key.join('.')} ${wayOut}`) };
}

describe('success cases', () => {
  it('ships the profiles shared and agents', () => {
    // ARRANGE
    const text = '';
    // ACT
    const actual = read(text);
    // ASSERT
    expect(actual).toEqual({ value: SHIPPED, faults: [] });
  });

  it('changes only the given fields of a shipped profile, and fills a new one from shared as configured', () => {
    // ARRANGE
    const text = 'slots: { profiles: { night: { cpuPercent: 90 }, shared: { maxToolSlots: 1 } } }';
    // ACT
    const actual = read(text);
    // ASSERT
    const shared = { ...SHARED, maxToolSlots: 1 };
    expect(actual).toEqual({
      value: { profile: 'shared', profiles: { shared, agents: AGENTS, night: { ...shared, cpuPercent: 90 } } },
      faults: [],
    });
  });
});

describe('failure cases', () => {
  it('keeps the shipped value of a field that is no whole number in its range, and says so', () => {
    // ARRANGE
    const fields = 'cpuPercent: 101, pushReserveSlots: -1, maxToolSlots: 1.5, minTestSlots: "3", maxTestSlots: 0';
    // ACT
    const actual = read(`slots: { profiles: { shared: { ${fields} } } }`);
    // ASSERT
    expect(actual).toEqual({
      value: SHIPPED,
      faults: [
        'slots.profiles.shared.cpuPercent 101 is not a whole number from 1 to 100',
        'slots.profiles.shared.pushReserveSlots -1 is not a whole number from 0',
        'slots.profiles.shared.maxToolSlots 1.5 is not a whole number from 1',
        'slots.profiles.shared.minTestSlots "3" is not a whole number from 1',
        'slots.profiles.shared.maxTestSlots 0 is not a whole number from 1',
      ],
    });
  });

  it.each([
    ['profiles: { shared: { testMax: 9 } }', 'slots.profiles.shared.testMax it is not a profile field'],
    ['profiles: { night: 5 }', 'slots.profiles.night it is not an object'],
    ['profiles: []', 'slots.profiles it is not an object'],
    ['profile: 7', 'slots.profile must be text'],
    ['enabled: false', 'slots.enabled is no key; known here: profile, profiles'],
  ])('ignores %s and goes on with the shipped profiles', (setting, fault) => {
    // ARRANGE
    const text = `slots: { ${setting} }`;
    // ACT
    const actual = read(text);
    // ASSERT
    expect(actual).toEqual({ value: SHIPPED, faults: [fault] });
  });
});

describe('edge cases', () => {
  it('keeps the good values beside a bad one', () => {
    // ARRANGE
    const text = 'slots: { profile: agents, profiles: { agents: { cpuPercent: 0, maxTestSlots: 6 } } }';
    // ACT
    const actual = read(text);
    // ASSERT
    expect(actual.value).toEqual({
      profile: 'agents',
      profiles: { shared: SHARED, agents: { ...AGENTS, maxTestSlots: 6 } },
    });
  });
});
