import type { AbsolutePath, Io, Ports, SlotPool } from '@hancrafted/kernel';

import type { ReadSettings } from '../facts/project-settings.types.ts';
import type { ReadStepSizes } from '../schedule/schedule.types.ts';

export type MutationPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface MutationContext {
  readonly ports: MutationPorts;
  readonly pool: SlotPool;
  readonly cwd: AbsolutePath;
  readonly io: Io;
  readonly readSettings: ReadSettings;
  readonly stepSizes?: ReadStepSizes;
}
