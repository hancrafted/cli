import type { AbsolutePath, ConfigFault } from '@hancrafted/kernel';

export interface SlotProfile {
  readonly cpuPercent: number;
  readonly pushReserveSlots: number;
  readonly maxToolSlots: number;
  readonly minTestSlots: number;
  readonly maxTestSlots: number;
}

export interface ProjectSlots {
  readonly enabled: boolean;
}

export interface UserSlots {
  readonly profile: string;
  readonly profiles: Readonly<Record<string, SlotProfile>>;
}

export interface SlotProfileSelection {
  readonly name: string;
  readonly profile: SlotProfile;
  readonly problems: readonly string[];
}

export interface SlotFault extends Pick<ConfigFault, 'key' | 'wayOut'> {
  readonly line: number;
}

export interface UserSettings {
  readonly path: AbsolutePath;
  readonly text: string | undefined;
  readonly kind: 'missing' | 'read' | 'unreadable';
  readonly value: UserSlots;
  readonly faults: readonly SlotFault[];
  readonly lines: readonly string[];
}
