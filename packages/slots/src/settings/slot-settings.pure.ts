import { describeSnapshot } from '../pool/slot-status.pure.ts';
import { describeSlotProfile, slotProfileOf } from './slot-profile.pure.ts';
import type { SlotSettings, SlotSettingSources } from './slot-settings.types.ts';
import { slotCapacity, slotsEnabled } from './slots-setting.pure.ts';

export function slotSettings({ machine, configured, user, overrides }: SlotSettingSources): SlotSettings {
  const enabled = slotsEnabled(machine, { forced: overrides.pool, configured });
  const selection = slotProfileOf(user.value, overrides.profile);
  const { cpuPercent, pushReserveSlots } = selection.profile;
  return {
    enabled,
    limits: { capacity: slotCapacity(overrides.capacity, machine.cores, cpuPercent), pushReserve: pushReserveSlots },
    stepSizes: enabled ? selection.profile : undefined,
    describe: (snapshot, isApplied) => [
      ...describeSnapshot(snapshot),
      ...describeSlotProfile(selection, isApplied, user),
    ],
  };
}
