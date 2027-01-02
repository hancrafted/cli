import type { Machine } from '@hancrafted/kernel';

import type { SlotsChoice } from './slots-setting.types.ts';

type SlotsMachine = Pick<Machine, 'platform' | 'continuousIntegration'>;

export function slotsEnabled(machine: SlotsMachine, { forced, configured }: SlotsChoice): boolean {
  if (machine.platform === 'win32') return false;
  if (forced === 'on' || forced === 'off') return forced === 'on';
  if (machine.continuousIntegration) return false;
  return configured;
}

export function slotCapacity(override: string | undefined, cores: number, cpuPercent: number): number {
  const requested = Number(override);
  if (Number.isInteger(requested) && requested > 0) return requested;
  const allButOne = Math.max(cores - 1, 1);
  return Math.min(Math.max(Math.floor((cores * cpuPercent) / 100), 1), allButOne);
}
