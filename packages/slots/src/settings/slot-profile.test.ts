import { describe, expect, it } from 'vitest';

import { slotProfileOf } from './slot-profile.pure.ts';
import { AGENTS, SHARED, userSlots } from './user-settings.testing.ts';

describe('success cases', () => {
  it('takes the profile that the user chose', () => {
    // ARRANGE
    const users = [userSlots(), userSlots('agents')];
    // ACT
    const actual = users.map((user) => slotProfileOf(user, undefined));
    // ASSERT
    expect(actual).toEqual([
      { name: 'shared', profile: SHARED, problems: [] },
      { name: 'agents', profile: AGENTS, problems: [] },
    ]);
  });

  it('prefers HANCRAFTED_SLOT_PROFILE to slots.profile, and ignores it when empty', () => {
    // ARRANGE
    const user = userSlots('shared');
    // ACT
    const actual = ['agents', ''].map((forced) => slotProfileOf(user, forced).name);
    // ASSERT
    expect(actual).toEqual(['agents', 'shared']);
  });
});

describe('failure cases', () => {
  it('falls back to shared for an unknown name, and names where it came from', () => {
    // ARRANGE
    const sources = [slotProfileOf(userSlots('typo'), undefined), slotProfileOf(userSlots(), 'toString')];
    // ACT
    const actual = sources.map(({ name, problems }) => [name, ...problems]);
    // ASSERT
    expect(actual).toEqual([
      ['shared', 'slots.profile "typo" is not a slot profile, using shared'],
      ['shared', 'HANCRAFTED_SLOT_PROFILE "toString" is not a slot profile, using shared'],
    ]);
  });
});

describe('edge cases', () => {
  it('lowers minTestSlots above maxTestSlots to maxTestSlots, and says so', () => {
    // ARRANGE
    const user = userSlots('shared', { shared: { ...SHARED, maxTestSlots: 2 } });
    // ACT
    const actual = slotProfileOf(user, undefined);
    // ASSERT
    expect(actual.profile).toEqual({ ...SHARED, minTestSlots: 2, maxTestSlots: 2 });
    expect(actual.problems).toEqual(['slot profile shared: minTestSlots 3 lowered to maxTestSlots 2']);
  });
});
