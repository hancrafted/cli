import type { Ports } from '@hancrafted/kernel';

import type { Zones } from './facts.types.ts';

export type DetectPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface Declared {
  readonly baseBranch: string | undefined;
  readonly zones: Zones;
}
