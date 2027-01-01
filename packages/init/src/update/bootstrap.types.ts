import type { Ports } from '@hancrafted/kernel';

import type { Manifest } from './manifest.types.ts';
import type { Part } from './part.types.ts';

export type GitPorts = Pick<Ports, 'proc' | 'machine' | 'hash'>;

export interface Bootstrap {
  readonly manifest: Manifest;
  readonly unknown: readonly Part[];
}
