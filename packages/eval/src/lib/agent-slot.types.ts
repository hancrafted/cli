import type { AbsolutePath, SlotPool } from '@hancrafted/kernel';

export interface AgentSlot {
  readonly slots: SlotPool;
  readonly cwd: AbsolutePath;
  readonly label: string;
}
