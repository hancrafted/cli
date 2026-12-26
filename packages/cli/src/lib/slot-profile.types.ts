import type { AbsolutePath } from '@hancrafted/kernel';

export interface SlotProfile {
  readonly cpuPercent: number;
  readonly pushReserve: number;
  readonly toolMaximum: number;
  readonly testMinimum: number;
  readonly testMaximum: number;
}

export interface ResolvedSlotProfile {
  readonly profile: SlotProfile;
  readonly problems: readonly string[];
}

export interface SlotProfileSelection extends ResolvedSlotProfile {
  readonly name: string;
}

export interface UserSettings {
  readonly path: AbsolutePath;
  readonly found: boolean;
  readonly values: unknown;
  readonly broken?: string;
  readonly problems: readonly string[];
}
