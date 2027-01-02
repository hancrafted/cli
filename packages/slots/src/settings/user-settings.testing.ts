import type { AbsolutePath } from '@hancrafted/kernel';

import type { SlotProfile, UserSettings } from './slot-profile.types.ts';

export const SHARED: SlotProfile = {
  cpuPercent: 75,
  pushReserveSlots: 2,
  maxToolSlots: 2,
  minTestSlots: 3,
  maxTestSlots: 4,
};
export const AGENTS: SlotProfile = { ...SHARED, cpuPercent: 100 };
export const USER_FILE = '/config/hancrafted.config.yaml' as AbsolutePath;

export const userSlots = (profile = 'shared', profiles: Readonly<Record<string, SlotProfile>> = {}) => ({
  profile,
  profiles: { shared: SHARED, agents: AGENTS, ...profiles },
});

export const userSettings = (given: Partial<UserSettings> = {}): UserSettings => ({
  path: USER_FILE,
  text: '',
  kind: 'read',
  value: userSlots(),
  faults: [],
  lines: [],
  ...given,
});
