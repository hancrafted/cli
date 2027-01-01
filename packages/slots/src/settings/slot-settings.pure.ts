import { describeSnapshot } from '../pool/slot-status.pure.ts';
import { describeSlotProfile, slotProfileOf, userSettingsOf } from './slot-profile.pure.ts';
import type { SlotSettings, SlotSettingSources } from './slot-settings.types.ts';
import { slotCapacity, slotsEnabled, slotsSettingOf } from './slots-setting.pure.ts';

export function slotSettings({ machine, projectConfig, userFile, overrides }: SlotSettingSources): SlotSettings {
  const enabled = slotsEnabled(machine, { forced: overrides.pool, configured: slotsSettingOf(projectConfig) });
  const user = userSettingsOf(userFile.path, userFile.content);
  const selection = slotProfileOf(user.values, overrides.profile);
  const { cpuPercent, pushReserve } = selection.profile;
  const notes = describeSlotProfile(selection, enabled, user);
  return {
    enabled,
    limits: { capacity: slotCapacity(overrides.capacity, machine.cores, cpuPercent), pushReserve },
    stepSizes: enabled ? selection.profile : undefined,
    describe: (snapshot) => [...describeSnapshot(snapshot), ...notes],
  };
}
