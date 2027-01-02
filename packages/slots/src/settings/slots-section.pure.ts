import type { Checked, ConfigFault, ConfigKey, ConfigSection } from '@hancrafted/kernel';

import { isRecord } from './record.pure.ts';
import type { ProjectSlots, SlotProfile, UserSlots } from './slot-profile.types.ts';

export const DEFAULT_PROFILE = 'shared';

const SHARED: SlotProfile = {
  cpuPercent: 75,
  pushReserveSlots: 2,
  maxToolSlots: 2,
  minTestSlots: 3,
  maxTestSlots: 4,
};

const RANGES: Readonly<Record<keyof SlotProfile, { readonly least: number; readonly most?: number }>> = {
  cpuPercent: { least: 1, most: 100 },
  pushReserveSlots: { least: 0 },
  maxToolSlots: { least: 1 },
  minTestSlots: { least: 1 },
  maxTestSlots: { least: 1 },
};

export const PROFILE_FIELDS = Object.keys(RANGES) as readonly (keyof SlotProfile)[];

const KEYS_OF_THE_USER: readonly unknown[] = ['profile', 'profiles'];
const USER_KEY =
  'is a setting of the user, not of a project; delete it here, and hancrafted slot names the file of the user';

const invalid = (key: ConfigKey, wayOut: string): ConfigFault => ({ code: 'CONFIG_INVALID_VALUE', key, wayOut });

function fieldFaults(key: ConfigKey, value: unknown): ConfigFault[] {
  const field = key.at(-1) as keyof SlotProfile;
  if (!PROFILE_FIELDS.includes(field)) {
    return [{ code: 'CONFIG_UNRECOGNISED_KEY', key, wayOut: 'it is not a profile field' }];
  }
  const { least, most = Number.MAX_SAFE_INTEGER } = RANGES[field];
  if (Number.isInteger(value) && Number(value) >= least && Number(value) <= most) return [];
  const range = RANGES[field].most === undefined ? `${least}` : `${least} to ${most}`;
  return [invalid(key, `${JSON.stringify(value)} is not a whole number from ${range}`)];
}

function profileOf(name: string, entry: unknown, base: SlotProfile): Checked<SlotProfile> {
  const key = ['profiles', name];
  if (!isRecord(entry)) return { value: base, faults: [invalid(key, 'it is not an object')] };
  const faults = Object.entries(entry).flatMap(([field, value]) => fieldFaults([...key, field], value));
  return { value: { ...base, ...entry }, faults };
}

function profilesOf(entries: unknown): Checked<UserSlots['profiles']> {
  if (!isRecord(entries)) return { value: {}, faults: [invalid(['profiles'], 'it is not an object')] };
  const { value: shared } = profileOf(DEFAULT_PROFILE, entries[DEFAULT_PROFILE], SHARED);
  const profiles = Object.entries(entries).map(([name, entry]) => ({ name, ...profileOf(name, entry, shared) }));
  return {
    value: Object.fromEntries(profiles.map(({ name, value }) => [name, value])),
    faults: profiles.flatMap(({ faults }) => faults),
  };
}

export const USER_SLOTS_SECTION: ConfigSection<'slots', UserSlots> = {
  name: 'slots',
  defaults: {
    profile: DEFAULT_PROFILE,
    profiles: { [DEFAULT_PROFILE]: SHARED, agents: { ...SHARED, cpuPercent: 100 } },
  },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['profile', 'profiles']);
    const profile = shape.text(slots.value.profile, ['profile']);
    const profiles = profilesOf(slots.value.profiles);
    return {
      value: { profile: profile.value, profiles: profiles.value },
      faults: [...slots.faults, ...profile.faults, ...profiles.faults],
    };
  },
};

export const SLOTS_SECTION: ConfigSection<'slots', ProjectSlots> = {
  name: 'slots',
  defaults: { enabled: true },
  check: (merged, shape) => {
    const slots = shape.record(merged, [], ['enabled']);
    const enabled = shape.flag(slots.value.enabled, ['enabled']);
    const unknown = slots.faults.map((fault) =>
      KEYS_OF_THE_USER.includes(fault.key[0]) ? { ...fault, wayOut: USER_KEY } : fault,
    );
    return { value: { enabled: enabled.value }, faults: [...unknown, ...enabled.faults] };
  },
};
