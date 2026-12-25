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
