import type { EpochMilliseconds, SlotPriority } from '@hancrafted/kernel';

export interface PoolSize {
  readonly capacity: number;
  readonly pushReserve: number;
}

export interface Holder {
  readonly checkout: string;
  readonly step: string;
  readonly slots: number;
  readonly heldMilliseconds: number;
}

export interface Waiter {
  readonly checkout: string;
  readonly step: string;
  readonly minimum: number;
  readonly maximum: number;
  readonly priority: SlotPriority;
  readonly waitedMilliseconds: number;
}

export interface CheckoutLoad {
  readonly checkout: string;
  readonly processes: number;
  readonly cores: number;
}

export interface Sample {
  readonly at: EpochMilliseconds;
  readonly slotsByCheckout: ReadonlyMap<string, number>;
  readonly waiting: number;
  readonly busyCores: number;
}

export type ColourByCheckout = ReadonlyMap<string, number>;

export interface MonitorState {
  readonly at: EpochMilliseconds;
  readonly size: PoolSize | undefined;
  readonly cores: number;
  readonly holders: readonly Holder[];
  readonly waiters: readonly Waiter[];
  readonly loads: readonly CheckoutLoad[];
  readonly history: readonly Sample[];
  readonly colours: ColourByCheckout;
}

export interface SlotMonitor {
  sample(): Promise<MonitorState>;
}

export interface PageOptions {
  readonly port: number;
  readonly page: string;
  readonly latest: () => MonitorState;
}

export interface PageServer {
  readonly url: string;
  readonly close: () => void;
}

export interface Column {
  readonly tip: string;
  readonly segments: readonly { readonly colour: string; readonly value: number }[];
}

export interface Liveness {
  readonly now: EpochMilliseconds;
  readonly isAlive: (pid: number) => boolean;
}

export type TimeOf = (at: EpochMilliseconds) => string;
