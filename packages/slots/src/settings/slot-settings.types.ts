import type { AbsolutePath, FsRead, Machine, PoolSnapshot } from '@hancrafted/kernel';

import type { PoolLimits } from '../pool/pool.types.ts';
import type { SlotProfile } from './slot-profile.types.ts';

export interface SlotOverrides {
  readonly pool: string | undefined;
  readonly profile: string | undefined;
  readonly capacity: string | undefined;
}

export interface SlotSettingSources {
  readonly machine: Pick<Machine, 'cores' | 'platform' | 'continuousIntegration'>;
  readonly projectConfig: unknown;
  readonly userFile: { readonly path: AbsolutePath; readonly content: FsRead };
  readonly overrides: SlotOverrides;
}

export interface SlotSettings {
  readonly enabled: boolean;
  readonly limits: PoolLimits;
  readonly stepSizes: SlotProfile | undefined;
  readonly describe: (snapshot: PoolSnapshot) => readonly string[];
}
