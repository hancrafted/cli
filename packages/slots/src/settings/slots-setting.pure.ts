import type { Machine } from '@hancrafted/kernel';

import type { SlotsChoice, SlotsSetting } from './slots-setting.types.ts';

const isSetting = (value: unknown): value is SlotsSetting => value === 'on' || value === 'off';

export function slotsSettingOf(config: unknown): SlotsSetting | undefined {
  if (typeof config !== 'object' || config === null || Array.isArray(config)) return undefined;
  const { slots } = config as Record<string, unknown>;
  if (typeof slots === 'boolean') return slots ? 'on' : 'off';
  return isSetting(slots) ? slots : undefined;
}

type SlotsMachine = Pick<Machine, 'platform' | 'continuousIntegration'>;

export function slotsEnabled(machine: SlotsMachine, { forced, configured }: SlotsChoice): boolean {
  if (machine.platform === 'win32') return false;
  if (isSetting(forced)) return forced === 'on';
  if (machine.continuousIntegration) return false;
  return configured === 'on';
}

export function slotCapacity(override: string | undefined, cores: number, cpuPercent: number): number {
  const requested = Number(override);
  if (Number.isInteger(requested) && requested > 0) return requested;
  const allButOne = Math.max(cores - 1, 1);
  return Math.min(Math.max(Math.floor((cores * cpuPercent) / 100), 1), allButOne);
}
